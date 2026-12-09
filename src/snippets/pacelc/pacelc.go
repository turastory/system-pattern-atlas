// Package pacelc replays writes and reads on a leader and its followers in different regions
// while the network is whole, to show the else-branch of PACELC: with no partition, a replicated
// store still trades latency against consistency.
//   - The leader (replica 0) applies each write, then ships it to every follower.
//   - Acks is how many followers must have applied a write before the client gets its answer:
//     0 is asynchronous replication, len(followers) synchronous to all, 1 in between.
//   - A read asks the replicas in ReadFrom and takes the newest version any of them holds.
//
// A read is stale when it returns an older version than a write acknowledged before the read
// began. Same model as pacelc.ts in this folder.
//
// Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design", IEEE Computer,
// February 2012: https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf
package pacelc

import "sort"

// Net gives the one-way delay in milliseconds of one message from region from to region to.
// Clients sit in a replica's region; replica i is in region i.
type Net interface {
	Delay(from, to int) float64
}

// Config is the ELC choice.
type Config struct {
	Acks     int   // followers that must apply a write before it is acknowledged
	ReadFrom []int // replicas a read asks
}

// Write is one acknowledged write.
type Write struct {
	Version   int
	InvokedAt float64
	AckedAt   float64
	AppliedAt []float64 // per replica
}

// Read is one answered read.
type Read struct {
	InvokedAt   float64
	RespondedAt float64
	Version     int
	Stale       bool
}

// Store replays one configuration. Writes come from a client in the leader's region.
type Store struct {
	cfg    Config
	net    Net
	n      int
	writes []Write
}

// New returns a store with n replicas.
func New(n int, cfg Config, net Net) *Store {
	return &Store{cfg: cfg, net: net, n: n}
}

// Write sends one write at invokedAt. Writes must come in time order; each replica applies them
// in version order.
func (s *Store) Write(invokedAt float64) Write {
	last := make([]float64, s.n)
	if len(s.writes) > 0 {
		last = s.writes[len(s.writes)-1].AppliedAt
	}
	applied := make([]float64, s.n)
	applied[0] = max(invokedAt+s.net.Delay(0, 0), last[0])
	acks := make([]float64, 0, s.n-1)
	for f := 1; f < s.n; f++ {
		applied[f] = max(applied[0]+s.net.Delay(0, f), last[f])
		acks = append(acks, applied[f]+s.net.Delay(f, 0))
	}
	ready := applied[0]
	if s.cfg.Acks > 0 {
		sort.Float64s(acks)
		ready = max(ready, acks[s.cfg.Acks-1])
	}
	w := Write{
		Version:   len(s.writes) + 1,
		InvokedAt: invokedAt,
		AckedAt:   ready + s.net.Delay(0, 0),
		AppliedAt: applied,
	}
	s.writes = append(s.writes, w)
	return w
}

// Read sends one read at invokedAt from a client in region from. Call it after every write that
// could reach the replicas first has been sent.
func (s *Store) Read(invokedAt float64, from int) Read {
	r := Read{InvokedAt: invokedAt}
	for _, replica := range s.cfg.ReadFrom {
		arrive := invokedAt + s.net.Delay(from, replica)
		r.RespondedAt = max(r.RespondedAt, arrive+s.net.Delay(replica, from))
		for _, w := range s.writes {
			if w.AppliedAt[replica] <= arrive {
				r.Version = max(r.Version, w.Version)
			}
		}
	}
	for _, w := range s.writes {
		if w.AckedAt <= invokedAt && w.Version > r.Version {
			r.Stale = true
		}
	}
	return r
}
