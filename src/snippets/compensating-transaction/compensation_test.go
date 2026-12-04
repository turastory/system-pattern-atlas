package compensation

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"sync"
	"testing"
	"time"
)

var trip = []Entry{
	{"flight", Started}, {"flight", Done},
	{"hotel", Started}, {"hotel", Done},
	{"car", Started},
}

type memLog struct {
	mu      sync.Mutex
	entries []Entry
}

func (m *memLog) append(_ context.Context, e Entry) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.entries = append(m.entries, e)
	return nil
}

func TestPending(t *testing.T) {
	if got := Pending(trip, true); !reflect.DeepEqual(got, []string{"car", "hotel", "flight"}) {
		t.Fatalf("with started: %v", got)
	}
	if got := Pending(trip, false); !reflect.DeepEqual(got, []string{"hotel", "flight"}) {
		t.Fatalf("done only: %v", got)
	}
	log := append(append([]Entry{}, trip[:4]...), Entry{"car", Failed}, Entry{"hotel", Compensated})
	if got := Pending(log, true); !reflect.DeepEqual(got, []string{"flight"}) {
		t.Fatalf("after refusal and one compensation: %v", got)
	}
}

func TestRetriesWithSameKeyUntilSuccess(t *testing.T) {
	var mu sync.Mutex
	applied := map[string]int{}
	var hotelKeys []string
	failures := 2
	handler := func(step string) func(context.Context, string) error {
		return func(_ context.Context, key string) error {
			mu.Lock()
			defer mu.Unlock()
			if step == "hotel" {
				hotelKeys = append(hotelKeys, key)
				if failures > 0 {
					failures--
					return errors.New("503 from the hotel API")
				}
			}
			if applied[key] == 0 {
				applied[key] = 1
			}
			return nil
		}
	}
	m := &memLog{entries: append([]Entry{}, trip...)}
	done, err := Compensate(context.Background(), Options{
		WorkflowID: "trip-7", Log: m.entries, Append: m.append,
		Handlers: map[string]func(context.Context, string) error{
			"flight": handler("flight"), "hotel": handler("hotel"), "car": handler("car"),
		},
		Initial: time.Millisecond, Max: 2 * time.Millisecond,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(done, []string{"car", "hotel", "flight"}) {
		t.Fatalf("order: %v", done)
	}
	if len(hotelKeys) != 3 || hotelKeys[0] != hotelKeys[2] || applied[Key("trip-7", "hotel")] != 1 {
		t.Fatalf("hotel keys %v applied %v", hotelKeys, applied)
	}
}

func TestResumesFromLog(t *testing.T) {
	var calls []string
	m := &memLog{entries: append(append([]Entry{}, trip...), Entry{"car", Compensated}, Entry{"hotel", Compensated})}
	h := func(step string) func(context.Context, string) error {
		return func(context.Context, string) error { calls = append(calls, step); return nil }
	}
	_, err := Compensate(context.Background(), Options{
		WorkflowID: "trip-7", Log: m.entries, Append: m.append,
		Handlers: map[string]func(context.Context, string) error{"flight": h("flight")},
	})
	if err != nil || !reflect.DeepEqual(calls, []string{"flight"}) {
		t.Fatalf("calls %v err %v", calls, err)
	}
}

func TestParallel(t *testing.T) {
	var mu sync.Mutex
	started := 0
	both := make(chan struct{})
	h := func(context.Context, string) error {
		mu.Lock()
		started++
		if started == 2 {
			close(both)
		}
		mu.Unlock()
		<-both // returns only once both compensations are running
		return nil
	}
	m := &memLog{}
	_, err := Compensate(context.Background(), Options{
		WorkflowID: "trip-7", Log: trip[:4], Append: m.append, Parallel: true,
		Handlers: map[string]func(context.Context, string) error{"flight": h, "hotel": h},
	})
	if err != nil || len(m.entries) != 2 {
		t.Fatalf("entries %v err %v", m.entries, err)
	}
}

func TestPermanentErrorStopsForAPerson(t *testing.T) {
	m := &memLog{}
	_, err := Compensate(context.Background(), Options{
		WorkflowID: "trip-7", Log: trip[:2], Append: m.append,
		Handlers: map[string]func(context.Context, string) error{
			"flight": func(context.Context, string) error { return fmt.Errorf("card closed: %w", ErrPermanent) },
		},
	})
	var stuck *StuckError
	if !errors.As(err, &stuck) || stuck.Step != "flight" || len(m.entries) != 0 {
		t.Fatalf("err %v entries %v", err, m.entries)
	}
}

func TestDelay(t *testing.T) {
	var got []time.Duration
	for n := 1; n <= 4; n++ {
		got = append(got, Delay(n, 400*time.Millisecond, 2*time.Second))
	}
	want := []time.Duration{400 * time.Millisecond, 800 * time.Millisecond, 1600 * time.Millisecond, 2 * time.Second}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v", got)
	}
}
