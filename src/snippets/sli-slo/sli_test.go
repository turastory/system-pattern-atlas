package slislo

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestEventsSplitAvailabilityAndLatency(t *testing.T) {
	clock := time.Unix(0, 0)
	now := func() time.Time { return clock }
	events := &Events{Threshold: 0.1}
	h := Instrument(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Query().Get("case") {
		case "fail":
			clock = clock.Add(time.Millisecond)
			w.WriteHeader(http.StatusInternalServerError)
		case "slow":
			clock = clock.Add(250 * time.Millisecond)
			_, _ = w.Write([]byte("ok"))
		case "missing":
			clock = clock.Add(time.Millisecond)
			w.WriteHeader(http.StatusNotFound)
		default:
			clock = clock.Add(20 * time.Millisecond)
			_, _ = w.Write([]byte("ok"))
		}
	}), events, now)

	for _, c := range []string{"ok", "ok", "slow", "fail", "missing"} {
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/?case="+c, nil))
	}

	if got, want := events.Availability(), (Counts{Good: 4, Valid: 5}); got != want {
		t.Fatalf("availability = %+v, want %+v", got, want)
	}
	// The failed request is not a valid latency event; the slow one is valid but not good.
	if got, want := events.Latency(), (Counts{Good: 3, Valid: 4}); got != want {
		t.Fatalf("latency = %+v, want %+v", got, want)
	}
}

func TestCountsMeetOneTargetAndMissAnother(t *testing.T) {
	// The recorded run's availability as the server counted it: 60 failures in 29,500 requests.
	c := Counts{Good: 29_440, Valid: 29_500}
	if !c.Meets(0.99) {
		t.Fatalf("%.5f should meet 99%%", c.Ratio())
	}
	if c.Meets(0.999) {
		t.Fatalf("%.5f should miss 99.9%%", c.Ratio())
	}
	if (Counts{}).Ratio() != 1 {
		t.Fatal("no valid events should read as nothing broken")
	}
}
