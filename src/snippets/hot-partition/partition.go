// Package partition holds the hot partition helpers from partition.ts:
//   - hash partitioning sends every request for one key to one partition;
//   - each partition has its own limit, which adaptive capacity can raise while the table's total
//     demand stays within its limit, up to a per-partition maximum;
//   - write sharding spreads a hot key over Suffixes keys; readers query every suffix and merge.
package partition

import (
	"fmt"
	"hash/fnv"
	"math/rand/v2"
	"sync"
	"time"
)

// Of returns the partition a key lives on under hash partitioning (32-bit FNV-1a).
func Of(key string, partitions int) int {
	h := fnv.New32a()
	_, _ = h.Write([]byte(key))
	return int(h.Sum32() % uint32(partitions))
}

// RandomShardKey adds a random suffix out of suffixes.
func RandomShardKey(key string, suffixes int) string {
	return fmt.Sprintf("%s#%d", key, rand.IntN(suffixes))
}

// CalculatedShardKey adds a suffix computed from attribute, so a reader can compute it again.
func CalculatedShardKey(key, attribute string, suffixes int) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(attribute))
	return fmt.Sprintf("%s#%d", key, h.Sum32()%uint32(suffixes))
}

// AllShardKeys lists every key a reader must query to see all of key's items.
func AllShardKeys(key string, suffixes int) []string {
	keys := make([]string, suffixes)
	for i := range keys {
		keys[i] = fmt.Sprintf("%s#%d", key, i)
	}
	return keys
}

// Adaptive bounds adaptive capacity: total demand within TableLimit, each partition at most
// PartitionMax per second.
type Adaptive struct {
	TableLimit   float64
	PartitionMax float64
}

// AdaptiveLimits raises each partition whose demand is over base to that demand, capped at
// PartitionMax, when the total demand is within TableLimit; otherwise every limit stays base.
func AdaptiveLimits(base float64, demand []float64, a Adaptive) []float64 {
	total := 0.0
	for _, d := range demand {
		total += d
	}
	limits := make([]float64, len(demand))
	for i, d := range demand {
		limits[i] = base
		if total <= a.TableLimit {
			limits[i] = max(base, min(a.PartitionMax, d))
		}
	}
	return limits
}

// Limiter is a token bucket per partition, refilled at its limit per second and holding at
// most Burst worth of it.
type Limiter struct {
	mu     sync.Mutex
	limits []float64
	tokens []float64
	burst  time.Duration
	last   time.Time
}

// NewLimiter gives every partition limitPerSecond.
func NewLimiter(partitions int, limitPerSecond float64, burst time.Duration, now time.Time) *Limiter {
	l := &Limiter{limits: make([]float64, partitions), tokens: make([]float64, partitions), burst: burst, last: now}
	for i := range l.limits {
		l.limits[i] = limitPerSecond
		l.tokens[i] = limitPerSecond * burst.Seconds()
	}
	return l
}

// SetLimits replaces the per-partition limits, for example with AdaptiveLimits.
func (l *Limiter) SetLimits(limits []float64) {
	l.mu.Lock()
	defer l.mu.Unlock()
	copy(l.limits, limits)
}

// Allow takes a token from partition at now; false means the request is throttled.
func (l *Limiter) Allow(partition int, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if elapsed := now.Sub(l.last).Seconds(); elapsed > 0 {
		l.last = now
		for i, limit := range l.limits {
			l.tokens[i] = min(limit*l.burst.Seconds(), l.tokens[i]+limit*elapsed)
		}
	}
	if l.tokens[partition] < 1 {
		return false
	}
	l.tokens[partition]--
	return true
}
