package loadshedding

import (
	"math"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type clock struct{ t time.Time }

func (c *clock) now() time.Time { return c.t }
func (c *clock) at(ms int) time.Time {
	return time.Unix(0, 0).Add(time.Duration(ms) * time.Millisecond)
}
func (c *clock) set(ms int)  { c.t = c.at(ms) }
func newClock() *clock       { return &clock{t: time.Unix(0, 0)} }
func ms(d int) time.Duration { return time.Duration(d) * time.Millisecond }

var cfg = Config{
	ConcurrencyUpdateInterval: 100 * time.Millisecond,
	MaxConcurrencyLimit:       1000,
	SampleAggregatePercentile: 50,
	MinRTTInterval:            60 * time.Second,
	RequestCount:              5,
	Jitter:                    0,
	MinConcurrency:            3,
	Buffer:                    25,
}

// serve sends n requests at the current time that each take latency.
func serve(c *Controller, clk *clock, n int, latency time.Duration) int {
	start := clk.t
	admitted := 0
	for range n {
		clk.t = start
		done, ok := c.Acquire()
		if !ok {
			continue
		}
		admitted++
		clk.t = start.Add(latency)
		done(true)
	}
	clk.t = start
	return admitted
}

func measured(clk *clock) *Controller {
	c := New(cfg, clk.now)
	for i := range cfg.RequestCount {
		clk.set(i)
		serve(c, clk, 1, ms(40))
	}
	return c
}

func TestPinnedToMinConcurrencyWhileMeasuringMinRTT(t *testing.T) {
	clk := newClock()
	c := New(cfg, clk.now)
	for i := range 3 {
		if _, ok := c.Acquire(); !ok {
			t.Fatalf("request %d rejected under min_concurrency", i)
		}
	}
	if _, ok := c.Acquire(); ok {
		t.Fatal("4th request admitted while the limit is pinned to 3")
	}
}

func TestMinRTTThenGrowth(t *testing.T) {
	clk := newClock()
	c := measured(clk)
	if c.MinRTT() != ms(40) {
		t.Fatalf("minRTT = %v, want 40ms", c.MinRTT())
	}
	clk.set(50)
	serve(c, clk, 3, ms(40))
	clk.set(144)
	// gradient 1.25: 3*1.25 = 3.75, + sqrt(3.75) = 5.68, floor 5.
	if got := c.Limit(); got != 5 {
		t.Fatalf("limit = %d, want 5", got)
	}
}

func TestLimitAtMostHalvesWhenLatencyRises(t *testing.T) {
	clk := newClock()
	c := measured(clk)
	for at := 50; at < 1050; at += 100 {
		clk.set(at)
		serve(c, clk, 50, ms(40))
	}
	clk.set(1144)
	before := c.Limit()
	clk.set(1200)
	serve(c, clk, 10, ms(400))
	clk.set(1644)
	half := float64(before) * 0.5
	want := int(half + math.Sqrt(half))
	if got := c.Limit(); got != want {
		t.Fatalf("limit = %d, want %d (from %d)", got, want, before)
	}
}

func TestMeasuresMinRTTAgainAfterInterval(t *testing.T) {
	clk := newClock()
	c := measured(clk)
	for at := 50; at < 1050; at += 100 {
		clk.set(at)
		serve(c, clk, 50, ms(40))
	}
	clk.set(60_100)
	if got := c.Limit(); got != 3 {
		t.Fatalf("limit = %d during the next minRTT window, want 3", got)
	}
}

func TestMiddlewareAnswers503OverTheLimit(t *testing.T) {
	clk := newClock()
	c := New(cfg, clk.now)
	release := make(chan struct{})
	started := make(chan struct{}, 3)
	handler := Middleware(c, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started <- struct{}{}
		<-release
	}))
	for range 3 {
		go handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/", nil))
	}
	for range 3 {
		<-started
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	close(release)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", rec.Code)
	}
}

func TestStale(t *testing.T) {
	clk := newClock()
	if Stale(clk.at(0), clk.at(500), ms(500)) || !Stale(clk.at(0), clk.at(501), ms(500)) {
		t.Fatal("Stale must drop only requests that waited longer than maxQueue")
	}
}
