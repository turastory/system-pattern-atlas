// Package lamport is a Lamport clock (Lamport, CACM 1978): a process increments its counter
// between events, and on receiving a message sets the counter past the message's timestamp.
// Ordering by (counter, process) gives one total order that extends happened-before.
// Same rules as lamportClock.ts in this folder.
//
// https://lamport.azurewebsites.net/pubs/time-clocks.pdf
package lamport

import "cmp"

// Timestamp is a counter with the process that made it, which breaks ties.
type Timestamp struct {
	Counter int
	Process string
}

// Clock is one process's Lamport clock. It is not safe for concurrent use.
type Clock struct {
	process string
	counter int
}

// New returns the clock of process at zero.
func New(process string) *Clock { return &Clock{process: process} }

// Now is the counter between events.
func (c *Clock) Now() int { return c.counter }

// Tick stamps a local event or a send. A message carries the returned timestamp.
func (c *Clock) Tick() Timestamp {
	c.counter++
	return Timestamp{Counter: c.counter, Process: c.process}
}

// Receive stamps the receipt of a message carrying msg.
func (c *Clock) Receive(msg Timestamp) Timestamp {
	c.counter = max(c.counter, msg.Counter)
	return c.Tick()
}

// Compare orders timestamps by counter, then process: negative when a comes first.
func Compare(a, b Timestamp) int {
	if a.Counter != b.Counter {
		return cmp.Compare(a.Counter, b.Counter)
	}
	return cmp.Compare(a.Process, b.Process)
}
