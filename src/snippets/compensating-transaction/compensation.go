// Package compensation undoes the committed steps of a trip booking workflow (flight, hotel,
// car) with compensating transactions: new operations with the opposite business effect, run
// from an append-only progress log. The same rules as compensation.ts in this folder:
//
//   - A step is logged "started" before it is called. One that timed out stays "started" and
//     is compensated too, so its compensation must be a no-op when the step never ran.
//   - Compensations run newest first, or all at once when the steps are independent.
//   - A compensation is retried until it succeeds, with a capped backoff and the same
//     idempotency key on every attempt.
//   - "compensated" is logged after each success, so a restarted workflow resumes from the log.
//   - An error that retrying can't fix stops the workflow for a person.
package compensation

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"
)

type Status string

const (
	Started     Status = "started"
	Done        Status = "done"
	Failed      Status = "failed" // the service answered that it did nothing
	Compensated Status = "compensated"
)

type Entry struct {
	Step   string
	Status Status
}

// Pending returns the steps whose effect may exist and is not compensated yet, newest first.
func Pending(log []Entry, includeStarted bool) []string {
	latest := map[string]Status{}
	var order []string
	for _, e := range log {
		if _, seen := latest[e.Step]; !seen {
			order = append(order, e.Step)
		}
		latest[e.Step] = e.Status
	}
	var pending []string
	for i := len(order) - 1; i >= 0; i-- {
		s := latest[order[i]]
		if s == Done || (includeStarted && s == Started) {
			pending = append(pending, order[i])
		}
	}
	return pending
}

// Key is the idempotency key every attempt of one compensation carries.
func Key(workflowID, step string) string {
	return workflowID + "/" + step + "/compensate"
}

// Delay is the wait before retry attempt (1 for the first retry), doubling up to max.
func Delay(attempt int, initial, max time.Duration) time.Duration {
	d := initial
	for i := 1; i < attempt && d < max; i++ {
		d *= 2
	}
	if d > max {
		return max
	}
	return d
}

// ErrPermanent marks an error that retrying won't fix. Wrap it to stop for a person.
var ErrPermanent = errors.New("permanent")

// StuckError reports the compensation a person has to finish.
type StuckError struct {
	WorkflowID, Step string
	Err              error
}

func (e *StuckError) Error() string {
	return fmt.Sprintf("compensation of %s in %s needs a person: %v", e.Step, e.WorkflowID, e.Err)
}

func (e *StuckError) Unwrap() error { return e.Err }

type Options struct {
	WorkflowID string
	Log        []Entry
	// Append stores an entry durably before returning.
	Append   func(context.Context, Entry) error
	Handlers map[string]func(ctx context.Context, idempotencyKey string) error
	// SkipStarted compensates only steps that answered "done".
	SkipStarted  bool
	Parallel     bool
	Initial, Max time.Duration
}

// Compensate runs every pending compensation and returns the steps, newest first. It stops only
// when ctx ends or a handler returns an error wrapping ErrPermanent.
func Compensate(ctx context.Context, o Options) ([]string, error) {
	if o.Initial == 0 {
		o.Initial = 400 * time.Millisecond
	}
	if o.Max == 0 {
		o.Max = 30 * time.Second
	}
	pending := Pending(o.Log, !o.SkipStarted)
	undo := func(step string) error {
		handler, ok := o.Handlers[step]
		if !ok {
			return &StuckError{o.WorkflowID, step, errors.New("no compensation defined")}
		}
		key := Key(o.WorkflowID, step)
		for attempt := 0; ; attempt++ {
			if attempt > 0 {
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-time.After(Delay(attempt, o.Initial, o.Max)):
				}
			}
			err := handler(ctx, key)
			if err == nil {
				break
			}
			if errors.Is(err, ErrPermanent) {
				return &StuckError{o.WorkflowID, step, err}
			}
		}
		return o.Append(ctx, Entry{Step: step, Status: Compensated})
	}

	if !o.Parallel {
		for _, step := range pending {
			if err := undo(step); err != nil {
				return nil, err
			}
		}
		return pending, nil
	}
	var wg sync.WaitGroup
	errs := make([]error, len(pending))
	for i, step := range pending {
		wg.Add(1)
		go func(i int, step string) {
			defer wg.Done()
			errs[i] = undo(step)
		}(i, step)
	}
	wg.Wait()
	if err := errors.Join(errs...); err != nil {
		return nil, err
	}
	return pending, nil
}
