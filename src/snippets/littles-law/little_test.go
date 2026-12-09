package littleslaw

import (
	"errors"
	"math"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

// clock is a fake time source the tests move by hand.
type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) add(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

func near(t *testing.T, name string, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-9 {
		t.Errorf("%s = %v, want %v", name, got, want)
	}
}

// Two requests of 2 s and one of 1 s inside a 4 s window that starts and ends empty: the area
// is 5 request-seconds, so L = 5/4, λ = 3/4 and W = 5/3, and L = λW exactly.
func TestEmptyAtBothEndsHoldsExactly(t *testing.T) {
	c := &clock{t: time.Unix(0, 0)}
	m := NewMeter(c.now)
	a := m.Begin()
	c.add(time.Second)
	b := m.Begin()
	c.add(time.Second)
	a()
	cc := m.Begin()
	c.add(time.Second)
	b()
	cc()
	c.add(time.Second)

	w := m.Snapshot()
	near(t, "L", w.L, 5.0/4)
	near(t, "Lambda", w.Lambda, 3.0/4)
	near(t, "W", w.W, 5.0/3)
	near(t, "RelativeError", w.RelativeError(), 0)
	if w.InFlight != 0 || w.Completed != 3 {
		t.Fatalf("in flight %d, completed %d", w.InFlight, w.Completed)
	}
}

// A request still inside at the end of the window adds to L but not to W, so λW falls short
// of L. Averages taken over a window that cuts through long requests disagree.
func TestRequestStillInsideAtTheEndBreaksTheEquality(t *testing.T) {
	c := &clock{t: time.Unix(0, 0)}
	m := NewMeter(c.now)
	short := m.Begin()
	m.Begin() // never finishes inside the window
	c.add(time.Second)
	short()
	c.add(3 * time.Second)

	w := m.Snapshot()
	near(t, "L", w.L, 5.0/4)
	near(t, "LambdaW", w.LambdaW(), 2.0/4*1)
	if w.InFlight != 1 {
		t.Fatalf("in flight %d, want 1", w.InFlight)
	}
}

func TestDoneCountsOnce(t *testing.T) {
	c := &clock{t: time.Unix(0, 0)}
	m := NewMeter(c.now)
	done := m.Begin()
	c.add(time.Second)
	done()
	done()
	if w := m.Snapshot(); w.Completed != 1 || w.InFlight != 0 {
		t.Fatalf("completed %d, in flight %d", w.Completed, w.InFlight)
	}
}

func TestMiddlewareCountsTheRequestWhileTheHandlerRuns(t *testing.T) {
	c := &clock{t: time.Unix(0, 0)}
	m := NewMeter(c.now)
	var during int
	h := m.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		during = m.InFlight()
		c.add(20 * time.Millisecond)
	}))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/", nil))
	c.add(80 * time.Millisecond)
	if during != 1 {
		t.Fatalf("in flight inside the handler = %d, want 1", during)
	}
	w := m.Snapshot()
	near(t, "W", w.W, 0.02)
	near(t, "L", w.L, 0.2)
	near(t, "LambdaW", w.LambdaW(), 0.2)
}

func TestWorkers(t *testing.T) {
	for _, tc := range []struct {
		rps     float64
		service time.Duration
		util    float64
		want    int
	}{
		{300, 20 * time.Millisecond, 0.75, 8},
		{300, 20 * time.Millisecond, 1, 6},
		{100, 100 * time.Millisecond, 1, 10},
		{100, 10 * time.Second, 1, 1000},
		{1, time.Millisecond, 0.5, 1},
	} {
		got, err := Workers(tc.rps, tc.service, tc.util)
		if err != nil || got != tc.want {
			t.Errorf("Workers(%v, %v, %v) = %d, %v; want %d", tc.rps, tc.service, tc.util, got, err, tc.want)
		}
	}
	for _, util := range []float64{0, -0.5, 1.2} {
		if _, err := Workers(10, time.Second, util); !errors.Is(err, ErrUtilization) {
			t.Errorf("Workers utilization %v: err %v", util, err)
		}
	}
}
