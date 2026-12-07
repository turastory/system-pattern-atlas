package gracefulshutdown

import (
	"context"
	"errors"
	"net"
	"net/http"
	"testing"
	"time"
)

// start serves a handler that answers after ?ms= milliseconds and returns its address, the
// cancel that stands in for SIGTERM, and Run's result.
func start(t *testing.T, opt Options) (string, *Tracker, context.CancelFunc, <-chan error) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	tr := &Tracker{}
	mux := http.NewServeMux()
	mux.Handle("/readyz", tr.Readyz())
	mux.HandleFunc("/work", func(w http.ResponseWriter, r *http.Request) {
		d, _ := time.ParseDuration(r.URL.Query().Get("d"))
		select {
		case <-time.After(d):
			_, _ = w.Write([]byte("ok\n"))
		case <-r.Context().Done():
		}
	})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- Run(ctx, &http.Server{Handler: tr.Wrap(mux)}, ln, tr, opt) }()
	return "http://" + ln.Addr().String(), tr, cancel, done
}

func waitInFlight(t *testing.T, tr *Tracker, n int64) {
	t.Helper()
	for deadline := time.Now().Add(2 * time.Second); tr.InFlight() < n; {
		if time.Now().After(deadline) {
			t.Fatalf("in flight %d, want %d", tr.InFlight(), n)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestFinishesActiveRequestsAndRefusesNewConnections(t *testing.T) {
	url, tr, sigterm, done := start(t, Options{Timeout: 2 * time.Second})
	result := make(chan error, 1)
	go func() {
		resp, err := http.Post(url+"/work?d=300ms", "text/plain", nil)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				err = errors.New(resp.Status)
			}
		}
		result <- err
	}()
	waitInFlight(t, tr, 1)
	sigterm()
	if err := <-result; err != nil {
		t.Fatalf("request in progress at the signal: %v", err)
	}
	if err := <-done; err != nil {
		t.Fatalf("Run: %v", err)
	}
	if _, err := http.Get(url + "/readyz"); err == nil {
		t.Fatal("a new connection after the shutdown was accepted")
	}
}

func TestAsksKeepAliveClientsToCloseDuringTheDrain(t *testing.T) {
	url, tr, sigterm, done := start(t, Options{Delay: 200 * time.Millisecond, Timeout: 2 * time.Second})
	client := &http.Client{Transport: &http.Transport{}}
	resp, err := client.Get(url + "/work?d=1ms")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.Close {
		t.Fatal("keep-alive closed before the signal")
	}
	go func() {
		resp, err := client.Get(url + "/work?d=400ms")
		if err == nil {
			resp.Body.Close()
		}
	}()
	waitInFlight(t, tr, 1)
	sigterm()
	time.Sleep(50 * time.Millisecond)
	// During Delay the server still serves and still keeps connections alive, but /readyz fails.
	ready, err := client.Get(url + "/readyz")
	if err != nil {
		t.Fatal(err)
	}
	ready.Body.Close()
	if ready.StatusCode != http.StatusServiceUnavailable || ready.Close {
		t.Fatalf("during Delay: %d close=%t", ready.StatusCode, ready.Close)
	}
	// A request that runs into the Shutdown gets a response that says Connection: close.
	last := make(chan *http.Response, 1)
	go func() {
		resp, err := client.Get(url + "/work?d=300ms")
		if err != nil {
			t.Error(err)
			last <- nil
			return
		}
		resp.Body.Close()
		last <- resp
	}()
	// The client sets Close when the response carried "Connection: close".
	if r := <-last; r == nil || !r.Close {
		t.Fatalf("response during Shutdown: %+v", r)
	}
	if err := <-done; err != nil {
		t.Fatalf("Run: %v", err)
	}
}

func TestCutsOffRequestsThatOutlastTheTimeout(t *testing.T) {
	url, tr, sigterm, done := start(t, Options{Timeout: 100 * time.Millisecond})
	result := make(chan error, 1)
	go func() {
		resp, err := http.Get(url + "/work?d=2s")
		if err == nil {
			resp.Body.Close()
		}
		result <- err
	}()
	waitInFlight(t, tr, 1)
	began := time.Now()
	sigterm()
	if err := <-done; !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Run: %v, want DeadlineExceeded", err)
	}
	if err := <-result; err == nil {
		t.Fatal("a request longer than Timeout finished")
	}
	if took := time.Since(began); took > time.Second {
		t.Fatalf("shutdown took %v", took)
	}
}
