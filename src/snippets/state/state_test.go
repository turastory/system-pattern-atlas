package state

import (
	"errors"
	"testing"
)

func TestShipAfterCancelIsRejected(t *testing.T) {
	o := New()
	for _, e := range []Event{Pay, Cancel} {
		if err := o.Fire(e); err != nil {
			t.Fatal(err)
		}
	}
	if err := o.Fire(Ship); !errors.Is(err, ErrRejected) || o.State() != Cancelled {
		t.Fatalf("ship after cancel: err=%v state=%s", err, o.State())
	}
}

// violation checks the accepted events against rules written apart from the table.
func violation(accepted []Event) string {
	seen := map[Event]bool{}
	for _, e := range accepted {
		switch {
		case seen[e]:
			return e.String() + " twice"
		case seen[Cancel]:
			return e.String() + " after cancel"
		case e == Pack && !seen[Pay]:
			return "pack before pay"
		case e == Ship && !seen[Pack]:
			return "ship before pack"
		case e == Deliver && !seen[Ship]:
			return "deliver before ship"
		case e == Cancel && seen[Pack]:
			return "cancel after pack"
		}
		seen[e] = true
	}
	return ""
}

// TestEveryEventSequence replays every sequence of 1 to 6 events on a new order.
func TestEveryEventSequence(t *testing.T) {
	sequences := 0
	var walk func(seq []Event)
	walk = func(seq []Event) {
		if len(seq) > 0 {
			sequences++
			o := New()
			var accepted []Event
			for _, e := range seq {
				if o.Fire(e) == nil {
					accepted = append(accepted, e)
				}
			}
			if rule := violation(accepted); rule != "" {
				t.Fatalf("%v: %s", seq, rule)
			}
		}
		if len(seq) == 6 {
			return
		}
		for _, e := range Events {
			walk(append(seq[:len(seq):len(seq)], e))
		}
	}
	walk(nil)
	if sequences != 19530 {
		t.Fatalf("tried %d sequences", sequences)
	}
}
