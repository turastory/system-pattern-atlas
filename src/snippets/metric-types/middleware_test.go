package metrictypes

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type counter struct{ n int }

func (c *counter) Inc() { c.n++ }

type gauge struct{ n, max int }

func (g *gauge) Inc() {
	g.n++
	if g.n > g.max {
		g.max = g.n
	}
}
func (g *gauge) Dec() { g.n-- }

type observer struct{ values []float64 }

func (o *observer) Observe(v float64) { o.values = append(o.values, v) }

func TestInstrumentCountsTimesAndTracksInFlight(t *testing.T) {
	requests, inFlight, duration := &counter{}, &gauge{}, &observer{}
	clock := time.Unix(0, 0)
	now := func() time.Time { return clock }
	var seenInFlight int
	app := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seenInFlight = inFlight.n
		clock = clock.Add(250 * time.Millisecond)
		w.WriteHeader(http.StatusNoContent)
	})
	h := Instrument(app, Metrics{requests, inFlight, duration}, now)

	for range 3 {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/work", nil))
		if rec.Code != http.StatusNoContent {
			t.Fatalf("status %d", rec.Code)
		}
	}

	if requests.n != 3 {
		t.Fatalf("requests = %d, want 3", requests.n)
	}
	if seenInFlight != 1 || inFlight.n != 0 || inFlight.max != 1 {
		t.Fatalf("in flight during %d, after %d, max %d; want 1, 0, 1", seenInFlight, inFlight.n, inFlight.max)
	}
	if len(duration.values) != 3 || duration.values[0] != 0.25 {
		t.Fatalf("durations = %v, want three of 0.25", duration.values)
	}
}

func TestInstrumentCountsAPanickingRequest(t *testing.T) {
	requests, inFlight, duration := &counter{}, &gauge{}, &observer{}
	h := Instrument(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("boom") }),
		Metrics{requests, inFlight, duration}, time.Now)
	func() {
		defer func() { _ = recover() }()
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/", nil))
	}()
	if requests.n != 1 || inFlight.n != 0 || len(duration.values) != 1 {
		t.Fatalf("after panic: requests %d, in flight %d, durations %d", requests.n, inFlight.n, len(duration.values))
	}
}
