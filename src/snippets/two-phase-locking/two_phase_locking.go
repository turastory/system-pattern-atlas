// Package twophaselocking is a lock table that enforces two-phase locking: shared (S) and
// exclusive (X) locks per item, the two phase rule (no new lock after the first release), and
// deadlock detection on the waits-for graph. The rules follow Bernstein, Hadzilacos and Goodman,
// "Concurrency Control and Recovery in Database Systems" (1987), chapter 3. Strict 2PL calls
// ReleaseAll at COMMIT or ROLLBACK, which is what MySQL InnoDB does with its row locks.
package twophaselocking

import (
	"fmt"
	"slices"
)

type Mode byte

const (
	Shared    Mode = 'S'
	Exclusive Mode = 'X'
)

// Compatible reports whether a lock in mode requested can be granted next to one in mode held.
func Compatible(held, requested Mode) bool { return held == Shared && requested == Shared }

// ErrTwoPhaseRule is returned when a transaction asks for a lock after releasing one.
type ErrTwoPhaseRule struct{ Tx, Item string }

func (e ErrTwoPhaseRule) Error() string {
	return fmt.Sprintf("%s already released a lock and may not lock %s (two phase rule)", e.Tx, e.Item)
}

type holder struct {
	tx   string
	mode Mode
}

// Table holds the granted locks. The zero value is not usable; call NewTable.
type Table struct {
	holders   map[string][]holder
	shrinking map[string]bool
}

func NewTable() *Table {
	return &Table{holders: map[string][]holder{}, shrinking: map[string]bool{}}
}

// Request grants mode on item to tx, or returns the transactions that block it. A transaction
// holding S upgrades to X when no one else holds the item.
func (t *Table) Request(tx, item string, mode Mode) (blockers []string, err error) {
	current := t.holders[item]
	for _, h := range current {
		if h.tx == tx && (h.mode == Exclusive || mode == Shared) {
			return nil, nil
		}
	}
	if t.shrinking[tx] {
		return nil, ErrTwoPhaseRule{Tx: tx, Item: item}
	}
	for _, h := range current {
		if h.tx != tx && !Compatible(h.mode, mode) {
			blockers = append(blockers, h.tx)
		}
	}
	if len(blockers) > 0 {
		return blockers, nil
	}
	rest := slices.DeleteFunc(slices.Clone(current), func(h holder) bool { return h.tx == tx })
	t.holders[item] = append(rest, holder{tx: tx, mode: mode})
	return nil, nil
}

// ReleaseAll releases every lock of tx at once (Strict 2PL: at COMMIT or ROLLBACK).
func (t *Table) ReleaseAll(tx string) {
	for item, hs := range t.holders {
		rest := slices.DeleteFunc(slices.Clone(hs), func(h holder) bool { return h.tx == tx })
		if len(rest) == 0 {
			delete(t.holders, item)
		} else {
			t.holders[item] = rest
		}
	}
	t.shrinking[tx] = true
}

// Holds reports the mode tx holds on item, if any.
func (t *Table) Holds(tx, item string) (Mode, bool) {
	for _, h := range t.holders[item] {
		if h.tx == tx {
			return h.mode, true
		}
	}
	return 0, false
}

// FindCycle returns a cycle in the waits-for graph that starts and ends at from, or nil.
// waitsFor[t] lists the transactions t waits for.
func FindCycle(waitsFor map[string][]string, from string) []string {
	var path []string
	var visit func(tx string) []string
	visit = func(tx string) []string {
		if tx == from && len(path) > 0 {
			return slices.Clone(path)
		}
		if slices.Contains(path, tx) {
			return nil
		}
		path = append(path, tx)
		for _, next := range waitsFor[tx] {
			if cycle := visit(next); cycle != nil {
				return cycle
			}
		}
		path = path[:len(path)-1]
		return nil
	}
	return visit(from)
}
