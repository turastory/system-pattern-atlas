package deadline

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"
)

// envoyHop stands in for the Envoy pair between two services: it takes the route timeout
// from UpstreamTimeoutHeader (or routeTimeout), writes ExpectedTimeoutHeader for the next
// service and answers 504 when that time runs out.
func envoyHop(routeTimeout time.Duration, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		timeout := routeTimeout
		if ms, err := strconv.ParseInt(r.Header.Get(UpstreamTimeoutHeader), 10, 64); err == nil {
			timeout = time.Duration(ms) * time.Millisecond
		}
		r.Header.Del(UpstreamTimeoutHeader)
		r.Header.Set(ExpectedTimeoutHeader, strconv.FormatInt(timeout.Milliseconds(), 10))
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// service does `work` of local work, then calls downstream (if any) with the time left.
func service(work time.Duration, downstream string, seen chan<- time.Duration) http.Handler {
	return Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		if deadline, ok := ctx.Deadline(); ok && seen != nil {
			seen <- time.Until(deadline)
		}
		select {
		case <-time.After(work):
		case <-ctx.Done():
			http.Error(w, "deadline exceeded", http.StatusGatewayTimeout)
			return
		}
		if downstream == "" {
			_, _ = io.WriteString(w, "ok")
			return
		}
		req, err := NewRequest(ctx, http.MethodGet, downstream, 5*time.Millisecond)
		if err != nil {
			http.Error(w, err.Error(), http.StatusGatewayTimeout)
			return
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			http.Error(w, err.Error(), http.StatusGatewayTimeout)
			return
		}
		defer resp.Body.Close()
		w.WriteHeader(resp.StatusCode)
		_, _ = io.Copy(w, resp.Body)
	}))
}

func TestChainPassesShrinkingBudget(t *testing.T) {
	seenC := make(chan time.Duration, 1)
	seenB := make(chan time.Duration, 1)
	// Route timeouts of 15 s are Envoy's default; the propagated header overrides them.
	c := httptest.NewServer(envoyHop(15*time.Second, service(0, "", seenC)))
	defer c.Close()
	b := httptest.NewServer(envoyHop(15*time.Second, service(50*time.Millisecond, c.URL, seenB)))
	defer b.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
	defer cancel()
	req, err := NewRequest(ctx, http.MethodGet, b.URL, 0)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	budgetB, budgetC := <-seenB, <-seenC
	if budgetB > 500*time.Millisecond || budgetB < 400*time.Millisecond {
		t.Errorf("B got %v, want a little under 500ms", budgetB)
	}
	// C gets what B had left after 50ms of work and the 5ms reserve (headers round up to 1ms).
	if limit := budgetB - 55*time.Millisecond + time.Millisecond; budgetC > limit {
		t.Errorf("C got %v, want at most %v", budgetC, limit)
	}
}

func TestSlowHopStopsWhenCallerGivesUp(t *testing.T) {
	stopped := make(chan bool, 1)
	slow := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-time.After(2 * time.Second):
			stopped <- false
		case <-r.Context().Done():
			stopped <- true
			// The propagated deadline can end this hop a moment before the caller's own; holding
			// the reply keeps the caller from getting an empty answer before its deadline fires.
			time.Sleep(500 * time.Millisecond)
		}
	}))
	c := httptest.NewServer(envoyHop(15*time.Second, slow))
	defer c.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	req, err := NewRequest(ctx, http.MethodGet, c.URL, 0)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	if _, err := http.DefaultClient.Do(req); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want context.DeadlineExceeded", err)
	}
	if !<-stopped {
		t.Fatal("the slow hop kept working after the deadline")
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("took %v, want about 100ms", elapsed)
	}
}

func TestSpentBudgetIsNotSent(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Millisecond)
	defer cancel()
	if _, err := NewRequest(ctx, http.MethodGet, "http://example.invalid", 10*time.Millisecond); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want context.DeadlineExceeded", err)
	}
}

func TestZeroMeansNoTimeout(t *testing.T) {
	var hasDeadline bool
	h := Middleware(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		_, hasDeadline = r.Context().Deadline()
	}))
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set(ExpectedTimeoutHeader, "0")
	h.ServeHTTP(httptest.NewRecorder(), req)
	if hasDeadline {
		t.Fatal("a request with timeout 0 got a deadline; Envoy reads 0 as no timeout")
	}
}

func TestNoHeaderKeepsContext(t *testing.T) {
	var hasDeadline bool
	h := Middleware(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		_, hasDeadline = r.Context().Deadline()
	}))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/", nil))
	if hasDeadline {
		t.Fatal("a request without the header got a deadline")
	}
}
