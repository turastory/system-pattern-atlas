// Package postmortem tracks postmortem action items until they close.
//
// Add refuses an item without an owner, a priority or a tracking bug, because items without
// them are the ones that get forgotten. Report counts open and closed items at a moment and
// lists the open ones past their due date. CheckUserFacing applies the rule the Google SRE
// workbook quotes: a postmortem for a user-affecting outage has at least one P0 or P1 item.
//
// The due windows per priority are an example policy, not a standard; set your own.
package postmortem

import (
	"errors"
	"fmt"
	"sort"
	"time"
)

// Item is one action item from a postmortem.
type Item struct {
	ID       string
	Title    string
	Kind     string // prevent, mitigate, detect, repair, investigate
	Priority string // P0 to P3
	Owner    string
	Bug      string
	Opened   time.Time
	Closed   time.Time // zero while open
}

// DueAfter is the example policy: how long an item of each priority may stay open.
var DueAfter = map[string]time.Duration{
	"P0": 7 * 24 * time.Hour,
	"P1": 30 * 24 * time.Hour,
	"P2": 90 * 24 * time.Hour,
}

// Tracker holds the items of every postmortem.
type Tracker struct {
	items map[string]*Item
}

func NewTracker() *Tracker { return &Tracker{items: map[string]*Item{}} }

var ErrUntracked = errors.New("action item needs an owner, a priority and a tracking bug")

// Add records an open item.
func (t *Tracker) Add(item Item) error {
	if item.Owner == "" || item.Priority == "" || item.Bug == "" {
		return fmt.Errorf("%s: %w", item.ID, ErrUntracked)
	}
	if _, dup := t.items[item.ID]; dup {
		return fmt.Errorf("%s: already tracked", item.ID)
	}
	t.items[item.ID] = &item
	return nil
}

// Close marks an item done at `at`.
func (t *Tracker) Close(id string, at time.Time) error {
	item, ok := t.items[id]
	if !ok {
		return fmt.Errorf("%s: unknown item", id)
	}
	item.Closed = at
	return nil
}

// Summary is the tracker's state at one moment.
type Summary struct {
	Open, Closed int
	// Overdue lists open items past their due window, highest priority first.
	Overdue []string
}

// Report counts items as they stood at `at`.
func (t *Tracker) Report(at time.Time) Summary {
	var s Summary
	var overdue []*Item
	for _, item := range t.items {
		if item.Opened.After(at) {
			continue
		}
		if !item.Closed.IsZero() && !item.Closed.After(at) {
			s.Closed++
			continue
		}
		s.Open++
		if due, ok := DueAfter[item.Priority]; ok && at.Sub(item.Opened) > due {
			overdue = append(overdue, item)
		}
	}
	sort.Slice(overdue, func(i, j int) bool {
		if overdue[i].Priority != overdue[j].Priority {
			return overdue[i].Priority < overdue[j].Priority
		}
		return overdue[i].ID < overdue[j].ID
	})
	for _, item := range overdue {
		s.Overdue = append(s.Overdue, item.ID)
	}
	return s
}

// CheckUserFacing returns an error when a user-affecting postmortem has no P0 or P1 item.
func CheckUserFacing(items []Item) error {
	for _, item := range items {
		if item.Priority == "P0" || item.Priority == "P1" {
			return nil
		}
	}
	return errors.New("a user-affecting postmortem needs at least one P0 or P1 action item")
}
