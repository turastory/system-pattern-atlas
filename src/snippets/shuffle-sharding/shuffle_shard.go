// Package shufflesharding gives each customer its own hand of workers out of a shared fleet,
// so a customer that breaks the workers it reaches leaves few other customers without one.
//
//   - DealHand is stateless, like Route 53 Infima's SimpleSignatureShuffleSharder: the hand
//     comes from a hash of the customer id and a seed, so any client can compute it. Keep the
//     seed private to your service so nobody can pick ids that land on a chosen hand.
//   - TryHand is the fault-tolerant client the pattern needs: it tries the workers of the hand
//     in turn until one answers.
//   - Combinations and OverlapProbabilities give the numbers behind the isolation: C(n, k)
//     different hands, and how many workers two random hands share.
//
// DealHand gives the same hands as dealHand in shuffleShard.ts.
package shufflesharding

import (
	"context"
	"errors"
	"fmt"
	"math/big"
)

// ErrShardUnavailable is returned when every worker in the hand failed.
var ErrShardUnavailable = errors.New("shufflesharding: every worker in the hand failed")

// fnv1a32 is 32-bit FNV-1a of s's bytes.
func fnv1a32(s string) uint32 {
	hash := uint32(0x811c9dc5)
	for i := 0; i < len(s); i++ {
		hash ^= uint32(s[i])
		hash *= 0x01000193
	}
	return hash
}

// mulberry32 is a small seeded generator, the same as in the TypeScript example.
type mulberry32 struct{ state uint32 }

func (m *mulberry32) next() float64 {
	m.state += 0x6d2b79f5
	t := (m.state ^ (m.state >> 15)) * (m.state | 1)
	t ^= t + (t^(t>>7))*(t|61)
	return float64(t^(t>>14)) / 4294967296
}

// DealHand returns handSize of workers, from a seeded shuffle keyed by the customer id.
// The same id and seed always give the same hand.
func DealHand[T any](customerID string, workers []T, handSize int, seed string) ([]T, error) {
	if handSize > len(workers) {
		return nil, fmt.Errorf("shufflesharding: handSize %d is larger than the fleet (%d)", handSize, len(workers))
	}
	rng := &mulberry32{state: fnv1a32(seed + ":" + customerID)}
	deck := append([]T(nil), workers...)
	for i := 0; i < handSize; i++ {
		j := i + int(rng.next()*float64(len(deck)-i))
		deck[i], deck[j] = deck[j], deck[i]
	}
	return deck[:handSize], nil
}

// TryHand calls the workers of hand one after another, starting at start (rotate it to spread
// load), until one answers. It returns the worker that answered and its result. When every
// worker failed, the error wraps ErrShardUnavailable and each worker's error.
func TryHand[T, R any](ctx context.Context, hand []T, start int, call func(context.Context, T) (R, error)) (T, R, error) {
	var zeroT T
	var zeroR R
	errs := []error{ErrShardUnavailable}
	for i := range hand {
		if err := ctx.Err(); err != nil {
			return zeroT, zeroR, err
		}
		worker := hand[(start+i)%len(hand)]
		result, err := call(ctx, worker)
		if err == nil {
			return worker, result, nil
		}
		errs = append(errs, err)
	}
	return zeroT, zeroR, errors.Join(errs...)
}

// Combinations is C(n, k): how many different hands of k workers n workers give.
func Combinations(n, k int64) *big.Int {
	if k < 0 || k > n {
		return big.NewInt(0)
	}
	return new(big.Int).Binomial(n, k)
}

// OverlapProbabilities returns, for two customers with random hands of k out of n workers,
// the chance that they share exactly j workers, for j = 0..k.
func OverlapProbabilities(n, k int64) []float64 {
	total := new(big.Float).SetInt(Combinations(n, k))
	odds := make([]float64, k+1)
	for j := int64(0); j <= k; j++ {
		ways := new(big.Int).Mul(Combinations(k, j), Combinations(n-k, k-j))
		odds[j], _ = new(big.Float).Quo(new(big.Float).SetInt(ways), total).Float64()
	}
	return odds
}
