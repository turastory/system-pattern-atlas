// Package saga is a saga orchestrator: a business transaction across services runs as a sequence
// of local transactions. When a step fails, the orchestrator runs the compensations of the steps
// that already committed, newest first. A compensation is a new transaction with the opposite
// business effect (release the stock, refund the charge), not a database rollback.
//
// Steps are compensatable (undone by a compensation), one pivot (the point of no return) and
// retriable (after the pivot, retried until they succeed). Next is a pure reducer, so the
// orchestrator can save its State after every transition and resume after a restart.
package saga

import (
	"context"
	"errors"
	"fmt"
)

type Kind int

const (
	Compensatable Kind = iota
	Pivot
	Retriable
)

type Step struct {
	Name string
	Kind Kind
	// Compensation undoes this step. Set for compensatable steps only.
	Compensation string
}

type Definition struct {
	Steps []Step
	// MaxAttempts is the number of retries after the first failed attempt.
	MaxAttempts int
}

type Status string

const (
	Running      Status = "running"
	Compensating Status = "compensating"
	Completed    Status = "completed"
	Compensated  Status = "compensated"
	// Stuck: a retriable step or a compensation kept failing; a person has to finish it.
	Stuck Status = "stuck"
)

type State struct {
	Status Status
	// Position is the step index while running, or the index in Done while compensating.
	Position int
	Attempt  int
	// Done lists the compensatable steps that committed, in order.
	Done []string
}

// Validate checks that the steps are compensatable*, at most one pivot, then retriable*.
func (d Definition) Validate() error {
	previous := Compensatable
	for _, step := range d.Steps {
		if step.Kind < previous || (step.Kind == Pivot && previous == Pivot) {
			return fmt.Errorf("step %s: cannot follow the pivot or retriable steps", step.Name)
		}
		if (step.Kind == Compensatable) != (step.Compensation != "") {
			return fmt.Errorf("step %s: only compensatable steps have a compensation", step.Name)
		}
		previous = step.Kind
	}
	return nil
}

// Action returns the participant to call in this state: a step or a compensation name.
// It returns "" when the saga has ended.
func (d Definition) Action(s State) string {
	switch s.Status {
	case Running:
		return d.Steps[s.Position].Name
	case Compensating:
		for _, step := range d.Steps {
			if step.Name == s.Done[s.Position] {
				return step.Compensation
			}
		}
	}
	return ""
}

// Next applies the outcome of the last action. err == nil means it committed; a *StepError with
// Retryable false is a business refusal; any other error is treated as transient.
func (d Definition) Next(s State, err error) State {
	canRetry := s.Attempt < d.MaxAttempts
	retry := func() State { s.Attempt++; return s }
	switch s.Status {
	case Compensating:
		if err != nil {
			if canRetry {
				return retry()
			}
			s.Status = Stuck
			return s
		}
		s.Attempt = 0
		if s.Position == 0 {
			s.Status, s.Position = Compensated, -1
			return s
		}
		s.Position--
		return s
	case Running:
	default:
		return s
	}

	step := d.Steps[s.Position]
	if err == nil {
		if step.Kind == Compensatable {
			s.Done = append(append([]string(nil), s.Done...), step.Name)
		}
		s.Position++
		s.Attempt = 0
		if s.Position == len(d.Steps) {
			s.Status = Completed
		}
		return s
	}
	if step.Kind == Retriable {
		if canRetry {
			return retry()
		}
		s.Status = Stuck
		return s
	}
	var stepErr *StepError
	if canRetry && !(errors.As(err, &stepErr) && !stepErr.Retryable) {
		return retry()
	}
	s.Attempt = 0
	if len(s.Done) == 0 {
		s.Status, s.Position = Compensated, -1
		return s
	}
	s.Status, s.Position = Compensating, len(s.Done)-1
	return s
}

// StepError is a participant failure. Retryable false is a business refusal (out of stock).
type StepError struct {
	Reason    string
	Retryable bool
}

func (e *StepError) Error() string { return e.Reason }

// Participant runs one local transaction. It gets the saga id to dedupe a resent command.
type Participant func(ctx context.Context, sagaID string) error

// Store saves the state after every transition, before the next command is sent.
type Store interface {
	Save(ctx context.Context, sagaID string, s State) error
}

// Run drives one saga to completed, compensated or stuck.
func Run(ctx context.Context, d Definition, participants map[string]Participant, sagaID string, store Store) (State, error) {
	if err := d.Validate(); err != nil {
		return State{}, err
	}
	s := State{Status: Running}
	if err := store.Save(ctx, sagaID, s); err != nil {
		return s, err
	}
	for name := d.Action(s); name != ""; name = d.Action(s) {
		participant, ok := participants[name]
		if !ok {
			return s, fmt.Errorf("no participant for %s", name)
		}
		s = d.Next(s, participant(ctx, sagaID))
		if err := store.Save(ctx, sagaID, s); err != nil {
			return s, err
		}
	}
	return s, nil
}

// OrderSaga is the order saga from the TypeScript example and order-saga.asl.json.
var OrderSaga = Definition{
	Steps: []Step{
		{Name: "createOrder", Kind: Compensatable, Compensation: "rejectOrder"},
		{Name: "reserveStock", Kind: Compensatable, Compensation: "releaseStock"},
		{Name: "chargePayment", Kind: Compensatable, Compensation: "refundPayment"},
		{Name: "shipOrder", Kind: Pivot},
		{Name: "approveOrder", Kind: Retriable},
	},
	MaxAttempts: 3,
}
