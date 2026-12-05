package queuebacklog

import (
	"math"
	"testing"
	"time"
)

func TestLittlesLaw(t *testing.T) {
	// The AWS Builders' Library example: 100 messages/s at 100 ms is 10 in flight, at 10 s 1,000.
	if got := LittlesLaw(100, 100*time.Millisecond); got != 10 {
		t.Fatalf("L = %v, want 10", got)
	}
	if got := LittlesLaw(100, 10*time.Second); got != 1000 {
		t.Fatalf("L = %v, want 1000", got)
	}
}

func TestDrainTime(t *testing.T) {
	if got := DrainTime(200, 80, 100); got != 10*time.Second {
		t.Fatalf("drain = %v, want 10s", got)
	}
	if got := DrainTime(200, 50, 100); got != 4*time.Second {
		t.Fatalf("drain = %v, want 4s", got)
	}
	if got := DrainTime(200, 100, 100); got != time.Duration(math.MaxInt64) {
		t.Fatalf("drain with no spare capacity = %v, want max", got)
	}
	if got := DrainTime(0, 120, 100); got != 0 {
		t.Fatalf("empty backlog = %v, want 0", got)
	}
}

func TestFIFOTakesOldestAndTTLDropsExpired(t *testing.T) {
	start := time.Unix(0, 0)
	var expired []int
	q := Queue[int]{Order: FIFO, TTL: 900 * time.Millisecond, OnExpired: func(m Message[int]) {
		expired = append(expired, m.Body)
	}}
	for i := 0; i < 5; i++ {
		q.Push(i, start.Add(time.Duration(i)*300*time.Millisecond))
	}
	// At 1.25 s messages 0 (1.25 s old) and 1 (0.95 s old) are past 900 ms.
	m, ok := q.Take(start.Add(1250 * time.Millisecond))
	if !ok || m.Body != 2 {
		t.Fatalf("took %v %v, want 2", m.Body, ok)
	}
	if len(expired) != 2 || expired[0] != 0 || expired[1] != 1 {
		t.Fatalf("expired %v, want [0 1]", expired)
	}
	if q.Len() != 2 {
		t.Fatalf("len %d, want 2", q.Len())
	}
}

func TestLIFOTakesNewest(t *testing.T) {
	start := time.Unix(0, 0)
	q := Queue[string]{Order: LIFO}
	q.Push("old", start)
	q.Push("new", start.Add(time.Second))
	m, _ := q.Take(start.Add(2 * time.Second))
	if m.Body != "new" {
		t.Fatalf("took %q, want new", m.Body)
	}
	if age := q.OldestAge(start.Add(2 * time.Second)); age != 2*time.Second {
		t.Fatalf("oldest age %v, want 2s", age)
	}
}

func TestNoTTLKeepsEverything(t *testing.T) {
	start := time.Unix(0, 0)
	q := Queue[int]{}
	q.Push(1, start)
	if n := q.Expire(start.Add(time.Hour)); n != 0 || q.Len() != 1 {
		t.Fatalf("dropped %d, len %d", n, q.Len())
	}
}
