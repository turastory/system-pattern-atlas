// Package linearizability checks whether a recorded history of reads and writes on one register
// is linearizable: whether the operations fit one order that keeps real-time order (an operation
// that finished before another began comes first) and in which every read returns the latest
// write before it. Same search as linearizability.ts in this folder.
//
// Herlihy and Wing, "Linearizability: A Correctness Condition for Concurrent Objects" (1990).
// https://cs.brown.edu/people/mph/HerlihyW90/p463-herlihy.pdf
package linearizability

import (
	"errors"
	"fmt"
)

// Kind is what an operation did.
type Kind int

const (
	Read Kind = iota
	Write
)

// Operation is one completed call: the value written, or the value the read returned, with the
// times the client invoked it and got the response. Leave failed reads out of the history.
type Operation struct {
	Kind        Kind
	Value       int
	InvokedAt   float64
	RespondedAt float64
}

// MaxOperations bounds the exhaustive search (the placed set is a bit mask).
const MaxOperations = 30

// ErrTooLong is returned for histories longer than MaxOperations.
var ErrTooLong = errors.New("history too long for the exhaustive search")

type state struct {
	placed uint32
	value  int
}

// Check reports whether history, on a register that starts at initial, is linearizable, and
// if so one linearization order as indices into history.
func Check(history []Operation, initial int) (bool, []int, error) {
	if len(history) > MaxOperations {
		return false, nil, fmt.Errorf("%w: %d operations", ErrTooLong, len(history))
	}
	dead := map[state]bool{}
	order := make([]int, 0, len(history))

	var search func(placed uint32, value int) bool
	search = func(placed uint32, value int) bool {
		if len(order) == len(history) {
			return true
		}
		if dead[state{placed, value}] {
			return false
		}
		// An operation may go next only if no unplaced operation responded before it was invoked.
		earliest := 0.0
		first := true
		for i, op := range history {
			if placed&(1<<i) == 0 && (first || op.RespondedAt < earliest) {
				earliest, first = op.RespondedAt, false
			}
		}
		for i, op := range history {
			if placed&(1<<i) != 0 || op.InvokedAt > earliest {
				continue
			}
			if op.Kind == Read && op.Value != value {
				continue
			}
			next := value
			if op.Kind == Write {
				next = op.Value
			}
			order = append(order, i)
			if search(placed|1<<i, next) {
				return true
			}
			order = order[:len(order)-1]
		}
		dead[state{placed, value}] = true
		return false
	}

	if !search(0, initial) {
		return false, nil, nil
	}
	return true, append([]int(nil), order...), nil
}
