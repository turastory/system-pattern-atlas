package loadleveling

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

func TestPublishRejectsWhenFull(t *testing.T) {
	q := NewQueue[int](2)
	now := time.Unix(0, 0)
	if err := q.Publish(1, now); err != nil {
		t.Fatal(err)
	}
	if err := q.Publish(2, now); err != nil {
		t.Fatal(err)
	}
	if err := q.Publish(3, now); !errors.Is(err, ErrQueueFull) {
		t.Fatalf("third publish err = %v, want ErrQueueFull", err)
	}
	if q.Len() != 2 {
		t.Fatalf("len %d, want 2", q.Len())
	}
}

func TestConsumersDrainAtTheirOwnPace(t *testing.T) {
	q := NewQueue[int](100)
	for i := range 20 {
		if err := q.Publish(i, time.Now()); err != nil {
			t.Fatal(err)
		}
	}
	var done, running, peak atomic.Int32
	ctx, cancel := context.WithCancel(context.Background())
	go func() {
		for q.Len() > 0 || done.Load() < 20 {
			time.Sleep(time.Millisecond)
		}
		cancel()
	}()
	q.Run(ctx, 2, func(Message[int]) {
		n := running.Add(1)
		for {
			p := peak.Load()
			if n <= p || peak.CompareAndSwap(p, n) {
				break
			}
		}
		time.Sleep(2 * time.Millisecond)
		running.Add(-1)
		done.Add(1)
	})
	if done.Load() != 20 {
		t.Fatalf("handled %d, want 20", done.Load())
	}
	if peak.Load() > 2 {
		t.Fatalf("%d messages at once, want at most 2 consumers", peak.Load())
	}
}

func TestDesiredConsumersFollowsTheAWSExample(t *testing.T) {
	target := AcceptableBacklogPerConsumer(10*time.Second, 100*time.Millisecond)
	if target != 100 {
		t.Fatalf("target %d, want 100", target)
	}
	if got := DesiredConsumers(1500, target, 1, 50); got != 15 {
		t.Fatalf("got %d, want 15", got)
	}
	if got := DesiredConsumers(1000, 10, 2, 4); got != 4 {
		t.Fatalf("got %d, want the maximum 4", got)
	}
	if got := DesiredConsumers(0, 10, 2, 4); got != 2 {
		t.Fatalf("got %d, want the minimum 2", got)
	}
}
