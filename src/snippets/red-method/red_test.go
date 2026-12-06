package redmethod

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type record struct {
	route   string
	status  int
	seconds float64
}

type recorder struct{ got []record }

func (r *recorder) Record(route string, status int, seconds float64) {
	r.got = append(r.got, record{route, status, seconds})
}

func TestInstrumentRecordsRouteStatusAndDuration(t *testing.T) {
	rec := &recorder{}
	clock := time.Unix(0, 0)
	now := func() time.Time { return clock }
	search := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		clock = clock.Add(25 * time.Millisecond)
		if r.URL.Query().Get("q") == "" {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		_, _ = w.Write([]byte("ok"))
	})
	h := Instrument("/api/search", search, rec, now)

	for _, target := range []string{"/api/search?q=a", "/api/search?q=b", "/api/search"} {
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, target, nil))
	}

	want := []record{{"/api/search", 200, 0.025}, {"/api/search", 200, 0.025}, {"/api/search", 500, 0.025}}
	if len(rec.got) != len(want) {
		t.Fatalf("records = %v, want %v", rec.got, want)
	}
	for i := range want {
		if rec.got[i] != want[i] {
			t.Fatalf("record %d = %v, want %v", i, rec.got[i], want[i])
		}
	}
}

func TestInstrumentRecordsAPanicAsA500(t *testing.T) {
	rec := &recorder{}
	h := Instrument("/api/cart", http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("boom")
	}), rec, time.Now)
	func() {
		defer func() { _ = recover() }()
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/cart", nil))
	}()
	if len(rec.got) != 1 || rec.got[0].status != 500 || rec.got[0].route != "/api/cart" {
		t.Fatalf("records = %v, want one 500 on /api/cart", rec.got)
	}
}

func TestIsErrorCountsOnly5xx(t *testing.T) {
	for status, want := range map[int]bool{200: false, 202: false, 404: false, 429: false, 500: true, 503: true} {
		if IsError(status) != want {
			t.Fatalf("IsError(%d) = %v, want %v", status, !want, want)
		}
	}
}
