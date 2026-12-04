// Package timeorderedid makes UUIDv7s (RFC 9562) that sort by creation time.
// Same rules as timeOrderedId.ts in this folder.
//
// The first 48 bits hold the Unix time in milliseconds. Within one millisecond the 12-bit
// rand_a field is a counter (RFC 9562 section 6.2, Method 1) that starts from a random value
// with its top bit clear, so one Generator's ids never go backwards. When the counter runs out,
// the generator moves its timestamp one millisecond ahead of the clock. Ids from different
// generators are only as well ordered as their clocks agree.
//
// https://www.rfc-editor.org/rfc/rfc9562.html
package timeorderedid

import (
	"crypto/rand"
	"encoding/hex"
	"io"
	"sync"
	"time"
)

// UUID is 16 bytes in network byte order, so comparing bytes compares creation time first.
type UUID [16]byte

func (u UUID) String() string {
	h := hex.EncodeToString(u[:])
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:]
}

// Time returns the millisecond timestamp in the first 48 bits.
func (u UUID) Time() time.Time {
	var ms int64
	for _, b := range u[:6] {
		ms = ms<<8 | int64(b)
	}
	return time.UnixMilli(ms)
}

// Generator is safe for concurrent use.
type Generator struct {
	now    func() time.Time
	random io.Reader

	mu      sync.Mutex
	lastMs  int64
	counter uint16
}

// NewGenerator reads time from now and randomness from random; nil means the system's.
func NewGenerator(now func() time.Time, random io.Reader) *Generator {
	if now == nil {
		now = time.Now
	}
	if random == nil {
		random = rand.Reader
	}
	return &Generator{now: now, random: random, lastMs: -1}
}

// Next returns an id greater than every id this generator returned before.
func (g *Generator) Next() (UUID, error) {
	var u UUID
	if _, err := io.ReadFull(g.random, u[8:]); err != nil {
		return UUID{}, err
	}
	seed := (uint16(u[8])<<8 | uint16(u[9])) & 0x07ff

	g.mu.Lock()
	now := g.now().UnixMilli()
	switch {
	case now > g.lastMs:
		g.lastMs, g.counter = now, seed
	case g.counter < 0x0fff:
		g.counter++
	default:
		g.lastMs, g.counter = g.lastMs+1, seed
	}
	ms, counter := g.lastMs, g.counter
	g.mu.Unlock()

	for i := 5; i >= 0; i-- {
		u[i] = byte(ms)
		ms >>= 8
	}
	u[6] = 0x70 | byte(counter>>8)&0x0f
	u[7] = byte(counter)
	u[8] = u[8]&0x3f | 0x80
	return u, nil
}
