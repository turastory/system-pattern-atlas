// Package hlc is a hybrid logical clock (HLC) as in Kulkarni et al., "Logical Physical Clocks
// and Consistent Snapshots in Globally Distributed Databases" (2014), Figure 5.
// Same rules as hlc.ts in this folder.
//
// A timestamp is (L, C): L is the largest physical time the node has read or heard of, C counts
// events that share that L. A receive is always stamped after its send, even when the
// receiver's physical clock is behind. A message more than MaxOffset ahead of the local clock
// is refused.
//
// https://cse.buffalo.edu/tech-reports/2014-04.pdf
package hlc

import (
	"fmt"
	"math"
	"sync"
	"time"
)

// Timestamp is one HLC reading. Compare with Before.
type Timestamp struct {
	L int64 // largest physical time heard of, in nanoseconds
	C int32 // events seen at this L
}

// Before reports whether t comes before u: L first, then C.
func (t Timestamp) Before(u Timestamp) bool {
	return t.L < u.L || (t.L == u.L && t.C < u.C)
}

// OffsetError is returned by Receive for a message too far ahead of the local clock.
type OffsetError struct {
	AheadBy   time.Duration
	MaxOffset time.Duration
}

func (e *OffsetError) Error() string {
	return fmt.Sprintf("remote timestamp is %s ahead of the local clock (max offset %s)", e.AheadBy, e.MaxOffset)
}

// Clock is safe for concurrent use.
type Clock struct {
	physicalNow func() int64
	maxOffset   time.Duration

	mu sync.Mutex
	ts Timestamp
}

// New returns a clock that reads physicalNow (nanoseconds) and refuses messages more than
// maxOffset ahead of it. A maxOffset of 0 turns the check off.
func New(physicalNow func() int64, maxOffset time.Duration) *Clock {
	if maxOffset == 0 {
		maxOffset = time.Duration(math.MaxInt64)
	}
	return &Clock{physicalNow: physicalNow, maxOffset: maxOffset}
}

// Now returns the timestamp for a local event or a send.
func (c *Clock) Now() Timestamp {
	c.mu.Lock()
	defer c.mu.Unlock()
	previous := c.ts.L
	c.ts.L = max(previous, c.physicalNow())
	if c.ts.L == previous {
		c.ts.C++
	} else {
		c.ts.C = 0
	}
	return c.ts
}

// Receive returns the timestamp for receiving a message stamped m. The clock is unchanged when
// it returns an *OffsetError.
func (c *Clock) Receive(m Timestamp) (Timestamp, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	pt := c.physicalNow()
	if ahead := time.Duration(m.L - pt); ahead > c.maxOffset {
		return Timestamp{}, &OffsetError{AheadBy: ahead, MaxOffset: c.maxOffset}
	}
	previous := c.ts
	c.ts.L = max(previous.L, m.L, pt)
	switch {
	case c.ts.L == previous.L && c.ts.L == m.L:
		c.ts.C = max(previous.C, m.C) + 1
	case c.ts.L == previous.L:
		c.ts.C = previous.C + 1
	case c.ts.L == m.L:
		c.ts.C = m.C + 1
	default:
		c.ts.C = 0
	}
	return c.ts, nil
}
