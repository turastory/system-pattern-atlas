package rollingupdate

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func get(t *testing.T, h http.Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestReadyOnlyAfterWarmUpAndUntilTerminating(t *testing.T) {
	s := New("v2", 1, 50*time.Millisecond)
	if code := get(t, s.Readyz(), "/readyz").Code; code != http.StatusServiceUnavailable {
		t.Fatalf("before warm-up: %d", code)
	}
	if code := get(t, s.Work(), "/work").Code; code != http.StatusServiceUnavailable {
		t.Fatalf("work before warm-up: %d", code)
	}
	s.Warmed()
	if code := get(t, s.Readyz(), "/readyz").Code; code != http.StatusOK {
		t.Fatalf("after warm-up: %d", code)
	}
	s.Terminating()
	if code := get(t, s.Readyz(), "/readyz").Code; code != http.StatusServiceUnavailable {
		t.Fatalf("terminating: %d", code)
	}
	if code := get(t, s.Work(), "/work").Code; code != http.StatusOK {
		t.Fatalf("work while terminating must still be served: %d", code)
	}
}

func TestBusyWhenNoSlotFreesUp(t *testing.T) {
	s := New("v1", 1, 30*time.Millisecond)
	s.Warmed()
	var wg sync.WaitGroup
	wg.Add(1)
	go func() { defer wg.Done(); get(t, s.Work(), "/work?ms=200") }()
	time.Sleep(20 * time.Millisecond)
	rec := get(t, s.Wrap(s.Work()), "/work?ms=1")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("second request: %d", rec.Code)
	}
	if v := rec.Header().Get("X-Version"); v != "v1" {
		t.Fatalf("X-Version %q", v)
	}
	wg.Wait()
}

func TestRunDrainsActiveRequests(t *testing.T) {
	s := New("v1", 4, time.Second)
	s.Warmed()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- Run(ctx, &http.Server{Handler: s.Work()}, ln, 2*time.Second) }()
	code := make(chan int, 1)
	go func() {
		resp, err := http.Get("http://" + ln.Addr().String() + "/work?ms=300")
		if err != nil {
			code <- 0
			return
		}
		resp.Body.Close()
		code <- resp.StatusCode
	}()
	time.Sleep(100 * time.Millisecond)
	cancel()
	if c := <-code; c != http.StatusOK {
		t.Fatalf("in-flight request: %d", c)
	}
	if err := <-done; err != nil {
		t.Fatalf("Run: %v", err)
	}
}
