// Package mitigatefirst holds the controls that let an operator stop the damage before the
// cause is known, as the checkout service of the recorded mitigate-first runs used them:
//
//   - KillSwitch turns the new code path off at run time, without a deploy.
//   - Admission bounds the work in flight and sheds with ErrShed once its queue is full, so an
//     instance that gets more than it can serve answers 503 at once instead of slowing down.
//   - DrainSafe is the check of mitigation.ts: can the healthy instances carry the load alone?
package mitigatefirst

import (
	"context"
	"errors"
	"math"
	"sync/atomic"
)

// KillSwitch is safe for concurrent use. The zero value is off.
type KillSwitch struct{ on atomic.Bool }

func (k *KillSwitch) Set(on bool) { k.on.Store(on) }
func (k *KillSwitch) On() bool    { return k.on.Load() }

// ErrShed means the queue was full and the request was refused without waiting.
var ErrShed = errors.New("shed: queue full")

// Admission runs at most `workers` requests at once and lets at most `queue` more wait.
type Admission struct {
	slots   chan struct{}
	tickets chan struct{}
}

func NewAdmission(workers, queue int) *Admission {
	return &Admission{
		slots:   make(chan struct{}, workers),
		tickets: make(chan struct{}, workers+queue),
	}
}

// Do runs fn once a worker is free. It returns ErrShed at once when workers and queue are all
// taken, and ctx.Err() when the caller gives up while waiting.
func (a *Admission) Do(ctx context.Context, fn func()) error {
	select {
	case a.tickets <- struct{}{}:
	default:
		return ErrShed
	}
	defer func() { <-a.tickets }()
	select {
	case a.slots <- struct{}{}:
	case <-ctx.Done():
		return ctx.Err()
	}
	defer func() { <-a.slots }()
	fn()
	return nil
}

// Fleet is what the operator knows when deciding whether to drain.
type Fleet struct {
	Instances, Bad int
	// PerInstanceRPS is what one instance serves at full use.
	PerInstanceRPS, LoadRPS float64
	// MaxUtilization is the highest share of capacity the rest may run at (0.8 if zero).
	MaxUtilization float64
}

// DrainSafe reports the load over the healthy instances' capacity, whether it stays under the
// limit, and how many instances to add first when it does not.
func DrainSafe(f Fleet) (utilization float64, safe bool, add int) {
	limit := f.MaxUtilization
	if limit == 0 {
		limit = 0.8
	}
	healthy := f.Instances - f.Bad
	remaining := float64(healthy) * f.PerInstanceRPS
	utilization = math.Inf(1)
	if remaining > 0 {
		utilization = f.LoadRPS / remaining
	}
	needed := int(math.Ceil(f.LoadRPS / (f.PerInstanceRPS * limit)))
	return utilization, utilization <= limit, max(0, needed-healthy)
}
