// Package consistency shows Apache Cassandra's tunable consistency on one key: how many replicas
// a consistency level waits for, when reads and writes are guaranteed to overlap (R + W > N), last
// write wins with read repair, and a client-side session guard that gives read your writes and
// monotonic reads on top of fast reads at ONE. Same rules as eventualConsistency.ts in this folder;
// driver settings in application.conf.
//
// https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html (Tunable Consistency)
// https://cassandra.apache.org/doc/latest/cassandra/managing/operating/read_repair.html
package consistency

import (
	"context"
	"errors"
)

// Level is a consistency level, named as in CQL and the driver's basic.request.consistency.
type Level string

const (
	One    Level = "ONE"
	Quorum Level = "QUORUM"
	All    Level = "ALL"
)

// BlockFor is how many replicas must answer: ONE 1, QUORUM n/2+1 (integer division), ALL n.
func BlockFor(level Level, replicationFactor int) int {
	switch level {
	case One:
		return 1
	case All:
		return replicationFactor
	default:
		return replicationFactor/2 + 1
	}
}

// Overlaps reports whether every read set shares a replica with every acknowledged write.
func Overlaps(read, write Level, replicationFactor int) bool {
	return BlockFor(read, replicationFactor)+BlockFor(write, replicationFactor) > replicationFactor
}

// Cell is a column value with the write timestamp the coordinator gave it.
type Cell struct {
	Value     string
	Timestamp int64
}

// Reconcile returns the cell with the highest timestamp (last write wins).
func Reconcile(cells []Cell) (Cell, error) {
	if len(cells) == 0 {
		return Cell{}, errors.New("reconcile needs at least one cell")
	}
	newest := cells[0]
	for _, c := range cells[1:] {
		if c.Timestamp > newest.Timestamp {
			newest = c
		}
	}
	return newest, nil
}

// Replica holds one copy of the key.
type Replica struct {
	Name string
	Cell Cell
}

// Apply stores a write or a repair; an older or equal timestamp changes nothing.
func (r *Replica) Apply(c Cell) bool {
	if c.Timestamp <= r.Cell.Timestamp {
		return false
	}
	r.Cell = c
	return true
}

// ReadReplicas reads the replicas the coordinator picked. With blocking read repair and more than
// one replica, stale replicas get the newest cell before the result is returned (read_repair =
// 'BLOCKING'); a read at ONE never repairs.
func ReadReplicas(contacted []*Replica, blockingRepair bool) (Cell, []string, error) {
	cells := make([]Cell, 0, len(contacted))
	for _, r := range contacted {
		cells = append(cells, r.Cell)
	}
	newest, err := Reconcile(cells)
	if err != nil || !blockingRepair || len(contacted) < 2 {
		return newest, nil, err
	}
	var repaired []string
	for _, r := range contacted {
		if r.Apply(newest) {
			repaired = append(repaired, r.Name)
		}
	}
	return newest, repaired, nil
}

// Session keeps the newest timestamp one client wrote or saw.
type Session struct {
	highWater int64
	seen      bool
}

// Observe records an acknowledged write or a read the session showed.
func (s *Session) Observe(c Cell) {
	if !s.seen || c.Timestamp > s.highWater {
		s.highWater, s.seen = c.Timestamp, true
	}
}

// Accepts is false when showing c would go back before something the session wrote or saw.
func (s *Session) Accepts(c Cell) bool {
	return !s.seen || c.Timestamp >= s.highWater
}

// ReadFunc reads the key at a consistency level.
type ReadFunc func(ctx context.Context, level Level) (Cell, error)

// ReadInSession reads at ONE and retries at QUORUM when the fast read is older than the session
// allows. The retry only finds the session's own write when writes use QUORUM too.
func ReadInSession(ctx context.Context, s *Session, read ReadFunc) (Cell, Level, error) {
	fast, err := read(ctx, One)
	if err != nil {
		return Cell{}, One, err
	}
	if s.Accepts(fast) {
		s.Observe(fast)
		return fast, One, nil
	}
	strong, err := read(ctx, Quorum)
	if err != nil {
		return Cell{}, Quorum, err
	}
	s.Observe(strong)
	return strong, Quorum, nil
}
