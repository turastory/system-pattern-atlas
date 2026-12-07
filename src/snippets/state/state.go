// Package state keeps an order's lifecycle as one State value and a transition table. An event
// missing from the current state's row is rejected and leaves the order as it was. With the
// exhaustive linter (golangci.yml), adding a State or Event constant lists every switch and map
// literal that doesn't handle it yet.
package state

import (
	"errors"
	"fmt"
)

// State is the one step the order is in.
type State int

const (
	Created State = iota
	Paid
	Packed
	Shipped
	Delivered
	Cancelled
)

// Event is something that happens to an order.
type Event int

const (
	Pay Event = iota
	Pack
	Ship
	Deliver
	Cancel
)

// Events lists every event, for tests that try them in every order.
var Events = []Event{Pay, Pack, Ship, Deliver, Cancel}

// ErrRejected is returned for an event the order's state doesn't accept.
var ErrRejected = errors.New("event rejected")

type edge struct {
	on Event
	to State
}

// transitions lists, for each state, the events it accepts and the state each one leads to.
var transitions = map[State][]edge{
	Created:   {{Pay, Paid}, {Cancel, Cancelled}},
	Paid:      {{Pack, Packed}, {Cancel, Cancelled}},
	Packed:    {{Ship, Shipped}},
	Shipped:   {{Deliver, Delivered}},
	Delivered: nil,
	Cancelled: nil,
}

// Order holds its current state and nothing else.
type Order struct{ state State }

// New returns an order that has just been created.
func New() *Order { return &Order{state: Created} }

// State returns the step the order is in.
func (o *Order) State() State { return o.state }

// Fire applies an event, or returns ErrRejected and leaves the order as it was.
func (o *Order) Fire(e Event) error {
	for _, next := range transitions[o.state] {
		if next.on == e {
			o.state = next.to
			return nil
		}
	}
	return fmt.Errorf("%w: %s in %s", ErrRejected, e, o.state)
}

func (s State) String() string {
	switch s {
	case Created:
		return "created"
	case Paid:
		return "paid"
	case Packed:
		return "packed"
	case Shipped:
		return "shipped"
	case Delivered:
		return "delivered"
	case Cancelled:
		return "cancelled"
	}
	return "unknown"
}

func (e Event) String() string {
	switch e {
	case Pay:
		return "pay"
	case Pack:
		return "pack"
	case Ship:
		return "ship"
	case Deliver:
		return "deliver"
	case Cancel:
		return "cancel"
	}
	return "unknown"
}
