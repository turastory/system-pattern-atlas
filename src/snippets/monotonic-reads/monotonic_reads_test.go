package monotonicreads

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestParseLSN(t *testing.T) {
	l, err := ParseLSN("16/B374D848")
	if err != nil || l != LSN(0x16<<32|0xB374D848) || l.String() != "16/B374D848" {
		t.Fatalf("got %v, %v", l, err)
	}
	if _, err := ParseLSN("bogus"); err == nil {
		t.Fatal("parsed bogus")
	}
}

// fake returns a replica whose position follows positions, one per call, then stays.
func fake(name string, value int, positions ...LSN) Replica[int] {
	return Replica[int]{
		Name: name,
		Position: func(context.Context) (LSN, error) {
			p := positions[0]
			if len(positions) > 1 {
				positions = positions[1:]
			}
			return p, nil
		},
		Read: func(context.Context) (int, error) { return value, nil },
	}
}

func dead(name string) Replica[int] {
	err := errors.New("connection refused")
	return Replica[int]{
		Name:     name,
		Position: func(context.Context) (LSN, error) { return 0, err },
		Read:     func(context.Context) (int, error) { return 0, err },
	}
}

func TestRaisesTheFloorToTheReplicaItRead(t *testing.T) {
	r := Reader[int]{Replicas: []Replica[int]{fake("r1", 4, 0x402F758)}, Wait: time.Second, Poll: time.Millisecond}
	v, name, err := r.Read(context.Background())
	if err != nil || v != 4 || name != "r1" || r.Floor != 0x402F758 {
		t.Fatalf("got %d %s %v floor %v", v, name, err, r.Floor)
	}
}

func TestSkipsADeadReplicaAndWaitsForTheFloor(t *testing.T) {
	r := Reader[int]{
		Replicas: []Replica[int]{dead("r1"), fake("r2", 4, 0x402F600, 0x402F700, 0x402F7A0)},
		Wait:     time.Second,
		Poll:     time.Millisecond,
		Floor:    0x402F758,
	}
	v, name, err := r.Read(context.Background())
	if err != nil || v != 4 || name != "r2" || r.Floor != 0x402F7A0 {
		t.Fatalf("got %d %s %v floor %v", v, name, err, r.Floor)
	}
}

func TestFailsWhenNoReplicaReachesTheFloor(t *testing.T) {
	r := Reader[int]{Replicas: []Replica[int]{fake("r2", 1, 0x100)}, Wait: 5 * time.Millisecond, Poll: time.Millisecond, Floor: 0x500}
	if _, _, err := r.Read(context.Background()); !errors.Is(err, ErrNoReplica) {
		t.Fatalf("got %v", err)
	}
}
