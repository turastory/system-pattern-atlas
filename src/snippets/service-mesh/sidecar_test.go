package servicemesh

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

// upstream answers with the statuses in order (the last one repeats) and counts what it got.
func upstream(t *testing.T, delay time.Duration, statuses ...int) (*httptest.Server, *atomic.Int64) {
	var n atomic.Int64
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		i := int(n.Add(1)) - 1
		time.Sleep(delay)
		w.WriteHeader(statuses[min(i, len(statuses)-1)])
	}))
	t.Cleanup(srv.Close)
	return srv, &n
}

func sidecar(url string, retries int) *Sidecar {
	return &Sidecar{Upstream: url, Client: &http.Client{}, Timeout: time.Second,
		PerTryTimeout: 300 * time.Millisecond, NumRetries: retries}
}

func call(h http.Handler) int {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/work", nil))
	return rec.Code
}

func TestRetryHidesOneFailure(t *testing.T) {
	srv, got := upstream(t, 0, 503, 200)
	s := sidecar(srv.URL, 2)
	if code := call(s); code != 200 {
		t.Fatalf("status %d, want 200", code)
	}
	if got.Load() != 2 || s.Retries.Load() != 1 || s.RetrySuccess.Load() != 1 {
		t.Fatalf("upstream got %d, retries %d, retry successes %d", got.Load(), s.Retries.Load(), s.RetrySuccess.Load())
	}
}

func TestRetriesMultiplyWithTheApp(t *testing.T) {
	srv, got := upstream(t, 0, 503)
	s := sidecar(srv.URL, 2)
	// The app also tries three times.
	for try := 0; try < 3; try++ {
		if code := call(s); code != 503 {
			t.Fatalf("status %d, want 503", code)
		}
	}
	if got.Load() != 9 {
		t.Fatalf("upstream got %d attempts for one call, want 3 x 3 = 9", got.Load())
	}
}

func TestTimeoutEndsTheRequest(t *testing.T) {
	srv, got := upstream(t, time.Second, 200)
	s := sidecar(srv.URL, 2)
	start := time.Now()
	code := call(s)
	took := time.Since(start)
	if code != http.StatusGatewayTimeout || took > 1500*time.Millisecond {
		t.Fatalf("status %d after %v, want 504 within the 1 s timeout", code, took)
	}
	if got.Load() != 3 {
		t.Fatalf("upstream got %d attempts, want 3 (each cut at 300 ms)", got.Load())
	}
}
