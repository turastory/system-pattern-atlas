package pacelc

import "testing"

// wan is three regions: the leader's (0), one 15 ms away (1) and one 60 ms away (2), with 50 ms
// between 1 and 2 and 1 ms inside a region.
type wan struct{}

func (wan) Delay(from, to int) float64 {
	if from > to {
		from, to = to, from
	}
	switch {
	case from == to:
		return 1
	case from == 0 && to == 1:
		return 15
	case from == 0 && to == 2:
		return 60
	default:
		return 50
	}
}

func TestAsyncAcksAtOnceAndTheFarReplicaReadsStale(t *testing.T) {
	s := New(3, Config{Acks: 0, ReadFrom: []int{2}}, wan{})
	w := s.Write(0)
	if w.AckedAt != 2 {
		t.Fatalf("async write acked at %v, want 2", w.AckedAt)
	}
	if r := s.Read(10, 2); !r.Stale || r.Version != 0 || r.RespondedAt != 12 {
		t.Fatalf("read at 10 ms: %+v, want stale version 0 answered at 12", r)
	}
	if r := s.Read(w.AckedAt, 2); !r.Stale {
		t.Fatalf("a read that begins the moment the write is acknowledged must see it: %+v", r)
	}
	if r := s.Read(70, 2); r.Stale || r.Version != 1 {
		t.Fatalf("read at 70 ms: %+v, want version 1", r)
	}
}

func TestReadingTheLeaderIsFreshButCrossesTheWAN(t *testing.T) {
	s := New(3, Config{Acks: 0, ReadFrom: []int{0}}, wan{})
	s.Write(0)
	if r := s.Read(10, 2); r.Stale || r.RespondedAt-r.InvokedAt != 120 {
		t.Fatalf("leader read: %+v, want fresh after 120 ms", r)
	}
}

func TestSyncToAllWaitsForTheFarthestRoundTrip(t *testing.T) {
	s := New(3, Config{Acks: 2, ReadFrom: []int{2}}, wan{})
	w := s.Write(0)
	if w.AckedAt-w.InvokedAt != 122 {
		t.Fatalf("sync write took %v ms, want 1 + 120 + 1", w.AckedAt-w.InvokedAt)
	}
	if r := s.Read(w.AckedAt, 2); r.Stale || r.Version != 1 {
		t.Fatalf("read after the ack: %+v", r)
	}
}

func TestOneAckWithReadsThatOverlapTheWriteSet(t *testing.T) {
	near := New(3, Config{Acks: 1, ReadFrom: []int{2}}, wan{})
	if w := near.Write(0); w.AckedAt != 32 {
		t.Fatalf("one-ack write acked at %v, want 32", w.AckedAt)
	}
	if r := near.Read(40, 2); !r.Stale {
		t.Fatalf("R=1 on the far replica should miss the write: %+v", r)
	}
	quorum := New(3, Config{Acks: 1, ReadFrom: []int{2, 1}}, wan{})
	quorum.Write(0)
	if r := quorum.Read(40, 2); r.Stale || r.RespondedAt != 140 {
		t.Fatalf("R=2 with W=2 of N=3: %+v, want fresh at 140", r)
	}
}

func TestReplicasApplyInVersionOrder(t *testing.T) {
	s := New(3, Config{Acks: 0, ReadFrom: []int{2}}, &slowFirst{})
	s.Write(0)
	w2 := s.Write(5)
	if w2.AppliedAt[2] < 201 {
		t.Fatalf("version 2 applied at %v on replica 2, before version 1", w2.AppliedAt[2])
	}
}

// slowFirst delays only the first message to replica 2, by 200 ms.
type slowFirst struct{ sent bool }

func (s *slowFirst) Delay(from, to int) float64 {
	if from == 0 && to == 2 && !s.sent {
		s.sent = true
		return 200
	}
	return wan{}.Delay(from, to)
}
