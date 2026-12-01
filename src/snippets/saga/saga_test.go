package saga

import (
	"context"
	"errors"
	"reflect"
	"testing"
)

type memoryStore struct{ saved []State }

func (m *memoryStore) Save(_ context.Context, _ string, s State) error {
	m.saved = append(m.saved, s)
	return nil
}

// fakes returns participants that log calls. failures maps a name to a refusal (*StepError) or
// to a number of transient failures before it works.
func fakes(failures map[string]any) (map[string]Participant, *[]string) {
	calls := []string{}
	left := map[string]int{}
	for name, f := range failures {
		if n, ok := f.(int); ok {
			left[name] = n
		}
	}
	participants := map[string]Participant{}
	for _, step := range OrderSaga.Steps {
		for _, name := range []string{step.Name, step.Compensation} {
			if name == "" {
				continue
			}
			participants[name] = func(_ context.Context, _ string) error {
				calls = append(calls, name)
				if refusal, ok := failures[name].(*StepError); ok {
					return refusal
				}
				if left[name] > 0 {
					left[name]--
					return errors.New("timeout")
				}
				return nil
			}
		}
	}
	return participants, &calls
}

func run(t *testing.T, failures map[string]any) (State, []string, *memoryStore) {
	t.Helper()
	participants, calls := fakes(failures)
	store := &memoryStore{}
	s, err := Run(context.Background(), OrderSaga, participants, "o-1", store)
	if err != nil {
		t.Fatal(err)
	}
	return s, *calls, store
}

func TestCompletesWhenNothingFails(t *testing.T) {
	s, calls, _ := run(t, nil)
	want := []string{"createOrder", "reserveStock", "chargePayment", "shipOrder", "approveOrder"}
	if s.Status != Completed || !reflect.DeepEqual(calls, want) {
		t.Fatalf("status %s, calls %v", s.Status, calls)
	}
}

func TestCompensatesNewestFirst(t *testing.T) {
	s, calls, store := run(t, map[string]any{"chargePayment": &StepError{Reason: "card declined"}})
	want := []string{"createOrder", "reserveStock", "chargePayment", "releaseStock", "rejectOrder"}
	if s.Status != Compensated || !reflect.DeepEqual(calls, want) {
		t.Fatalf("status %s, calls %v", s.Status, calls)
	}
	if len(store.saved) != 6 {
		t.Fatalf("saved %d states, want one per transition (6)", len(store.saved))
	}
}

func TestPivotFailureUndoesEverythingBefore(t *testing.T) {
	_, calls, _ := run(t, map[string]any{"shipOrder": &StepError{Reason: "undeliverable"}})
	want := []string{"refundPayment", "releaseStock", "rejectOrder"}
	if !reflect.DeepEqual(calls[4:], want) {
		t.Fatalf("compensations %v", calls[4:])
	}
}

func TestRetriesTransientErrorsFirst(t *testing.T) {
	s, calls, _ := run(t, map[string]any{"reserveStock": 2})
	n := 0
	for _, c := range calls {
		if c == "reserveStock" {
			n++
		}
	}
	if s.Status != Completed || n != 3 {
		t.Fatalf("status %s, reserveStock called %d times", s.Status, n)
	}
}

func TestNoCompensationAfterThePivot(t *testing.T) {
	s, calls, _ := run(t, map[string]any{"approveOrder": 4})
	if s.Status != Stuck {
		t.Fatalf("status %s, want stuck", s.Status)
	}
	for _, c := range calls {
		if c == "refundPayment" {
			t.Fatal("refunded after the pivot")
		}
	}
}

func TestValidateRejectsCompensatableAfterPivot(t *testing.T) {
	d := Definition{Steps: []Step{OrderSaga.Steps[3], OrderSaga.Steps[1]}}
	if d.Validate() == nil {
		t.Fatal("want an error")
	}
	if OrderSaga.Validate() != nil {
		t.Fatal("OrderSaga should be valid")
	}
}
