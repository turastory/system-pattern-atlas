package fairqueue

import (
	"errors"
	"reflect"
	"sync"
	"testing"
	"time"
)

// Expected hands come from Kubernetes' shufflesharding.Dealer (k8s.io/apiserver v0.37.3).
func TestDealHandMatchesKubernetes(t *testing.T) {
	cases := []struct {
		hash       uint64
		deck, hand int
		want       []int
	}{
		{123456789, 128, 4, []int{21, 69, 35, 62}},
		{18446744073709551615, 2048, 4, []int{2047, 511, 1543, 534}},
		{FlowHash("tenant-a"), 8, 2, []int{3, 0}},
		{FlowHash("tenant-a"), 64, 8, []int{59, 49, 10, 18, 5, 34, 17, 44}},
	}
	for _, c := range cases {
		if got := DealHand(c.hash, c.deck, c.hand); !reflect.DeepEqual(got, c.want) {
			t.Errorf("DealHand(%d, %d, %d) = %v, want %v", c.hash, c.deck, c.hand, got, c.want)
		}
	}
}

func TestRejectsWhenSeatsAndQueueAreFull(t *testing.T) {
	s := New(Config{Queues: 8, HandSize: 1, QueueLengthLimit: 1, ConcurrencyLimit: 1})
	release, err := s.Admit("tenant-a")
	if err != nil {
		t.Fatal(err)
	}
	queued := make(chan error, 1)
	go func() {
		r, err := s.Admit("tenant-a")
		if err == nil {
			r()
		}
		queued <- err
	}()
	waitFor(t, func() bool { return queueLen(s) == 1 })
	if _, err := s.Admit("tenant-a"); !errors.Is(err, ErrRejected) {
		t.Fatalf("want ErrRejected for tenant-a, got %v", err)
	}
	release()
	if err := <-queued; err != nil {
		t.Fatal(err)
	}
}

func TestQuietFlowIsServedBeforeTheBusyFlowsBacklog(t *testing.T) {
	s := New(Config{Queues: 8, HandSize: 2, QueueLengthLimit: 10, ConcurrencyLimit: 1})
	release, _ := s.Admit("tenant-a")
	var mu sync.Mutex
	var order []string
	var wg sync.WaitGroup
	admit := func(flow string) {
		defer wg.Done()
		r, err := s.Admit(flow)
		if err != nil {
			t.Error(err)
			return
		}
		mu.Lock()
		order = append(order, flow)
		mu.Unlock()
		r()
	}
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go admit("tenant-a")
		waitFor(t, func() bool { return queueLen(s) == i+1 })
	}
	wg.Add(1)
	go admit("tenant-c")
	waitFor(t, func() bool { return queueLen(s) == 5 })
	release()
	wg.Wait()
	for i, flow := range order {
		if flow == "tenant-c" && i > 2 {
			t.Fatalf("tenant-c waited behind tenant-a's backlog: %v", order)
		}
	}
}

func queueLen(s *QueueSet) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	n := 0
	for _, q := range s.queues {
		n += len(q)
	}
	return n
}

func waitFor(t *testing.T, ok func() bool) {
	t.Helper()
	for deadline := time.Now().Add(time.Second); !ok(); time.Sleep(time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatal("timed out")
		}
	}
}
