// Package incident keeps the incident commander's board: who owns which task, which change is
// running, who answers stakeholders and who holds command. A chat bot or a small web page can
// enforce these rules during an incident:
//   - every task has one owner,
//   - one change to the system at a time, only with the commander's approval,
//   - stakeholder questions go to the communications lead when there is one,
//   - command changes hands only when the new commander acknowledges it.
package incident

import (
	"errors"
	"fmt"
	"sync"
	"time"
)

// ErrNoCommander is returned while command is being handed over and nobody holds it yet.
var ErrNoCommander = errors.New("no incident commander holds command")

// Entry is one line of the incident's timeline, kept for the postmortem.
type Entry struct {
	At   time.Time
	Who  string
	What string
}

// Board is safe for concurrent use.
type Board struct {
	mu        sync.Mutex
	now       func() time.Time
	commander string
	pending   string // offered command, not yet acknowledged
	comms     string
	owners    map[string]string
	change    string // person running the current change
	action    string
	timeline  []Entry
}

// NewBoard opens an incident with its first commander.
func NewBoard(commander string, now func() time.Time) *Board {
	b := &Board{now: now, commander: commander, owners: map[string]string{}}
	b.log(commander, "took command")
	return b
}

func (b *Board) log(who, what string) {
	b.timeline = append(b.timeline, Entry{At: b.now(), Who: who, What: what})
}

// SetComms names the communications lead.
func (b *Board) SetComms(by, person string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if err := b.isCommander(by); err != nil {
		return err
	}
	b.comms = person
	b.log(by, "named "+person+" communications lead")
	return nil
}

func (b *Board) isCommander(by string) error {
	if b.commander == "" {
		return ErrNoCommander
	}
	if by != b.commander {
		return fmt.Errorf("%s is not the incident commander (%s is)", by, b.commander)
	}
	return nil
}

// Assign gives a task to one person. A task someone else owns is refused.
func (b *Board) Assign(by, task, person string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if err := b.isCommander(by); err != nil {
		return err
	}
	if owner, ok := b.owners[task]; ok && owner != person {
		return fmt.Errorf("%s is owned by %s", task, owner)
	}
	b.owners[task] = person
	b.log(by, fmt.Sprintf("assigned %s to %s", task, person))
	return nil
}

// StartChange records a change to the system approved by the commander. Only one runs at a time.
func (b *Board) StartChange(approvedBy, person, action string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if err := b.isCommander(approvedBy); err != nil {
		return err
	}
	if b.change != "" {
		return fmt.Errorf("%s is already running %s", b.change, b.action)
	}
	b.change, b.action = person, action
	b.log(person, "started "+action)
	return nil
}

// EndChange marks the running change finished.
func (b *Board) EndChange(person, result string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.change == person {
		b.log(person, b.action+" "+result)
		b.change, b.action = "", ""
	}
}

// WhoAnswers names the person stakeholders should ask: the communications lead, else the
// commander. It is empty while command is being handed over.
func (b *Board) WhoAnswers() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.comms != "" {
		return b.comms
	}
	return b.commander
}

// OfferCommand starts a handoff. Until the new commander acknowledges, the old one keeps it.
func (b *Board) OfferCommand(by, to string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if err := b.isCommander(by); err != nil {
		return err
	}
	b.pending = to
	b.log(by, "offered command to "+to)
	return nil
}

// Acknowledge completes the handoff: "You're now the incident commander, okay?" "Okay."
func (b *Board) Acknowledge(person string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.pending != person {
		return fmt.Errorf("command was not offered to %s", person)
	}
	b.commander, b.pending = person, ""
	b.log(person, "took command")
	return nil
}

// Commander is the person holding command now.
func (b *Board) Commander() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.commander
}

// Timeline returns a copy of the log.
func (b *Board) Timeline() []Entry {
	b.mu.Lock()
	defer b.mu.Unlock()
	return append([]Entry(nil), b.timeline...)
}
