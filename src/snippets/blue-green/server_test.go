package bluegreen

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"sync/atomic"
	"testing"
	"time"
)

func start(t *testing.T, version string, drain time.Duration) (*Server, string, context.CancelFunc, <-chan error) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{Version: version}
	mux := http.NewServeMux()
	mux.Handle("/work", Work())
	srv := &http.Server{Handler: s.Wrap(mux)}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- Run(ctx, srv, ln, drain) }()
	return s, "http://" + ln.Addr().String(), cancel, done
}

func get(client *http.Client, url string) (string, error) {
	resp, err := client.Get(url)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	if resp.StatusCode != http.StatusOK {
		return "", errors.New(resp.Status)
	}
	return resp.Header.Get("X-Version"), nil
}

func TestTagsEveryResponseWithTheVersion(t *testing.T) {
	_, url, cancel, _ := start(t, "green", time.Second)
	defer cancel()
	got, err := get(http.DefaultClient, url+"/work?ms=1")
	if err != nil || got != "green" {
		t.Fatalf("got %q, %v", got, err)
	}
}

func TestDrainLetsARunningRequestFinish(t *testing.T) {
	s, url, cancel, done := start(t, "blue", 2*time.Second)
	result := make(chan error, 1)
	go func() {
		_, err := get(http.DefaultClient, url+"/work?ms=300")
		result <- err
	}()
	for s.InFlight() == 0 {
		time.Sleep(time.Millisecond)
	}
	cancel() // the router has switched; blue starts draining
	if err := <-result; err != nil {
		t.Fatalf("running request failed during drain: %v", err)
	}
	if err := <-done; err != nil {
		t.Fatalf("Run returned %v", err)
	}
	if _, err := get(http.DefaultClient, url+"/work?ms=1"); err == nil {
		t.Fatal("a new request reached the drained server")
	}
}

func TestDrainTimeoutCutsOffLongRequests(t *testing.T) {
	s, url, cancel, done := start(t, "blue", 100*time.Millisecond)
	result := make(chan error, 1)
	go func() {
		_, err := get(http.DefaultClient, url+"/work?ms=2000")
		result <- err
	}()
	for s.InFlight() == 0 {
		time.Sleep(time.Millisecond)
	}
	cancel()
	if err := <-done; !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Run returned %v, want the drain deadline", err)
	}
	if err := <-result; err == nil {
		t.Fatal("a request longer than the drain timeout still succeeded")
	}
}

func TestDrainClosesIdleKeepAliveConnections(t *testing.T) {
	_, url, cancel, done := start(t, "blue", time.Second)
	var dials atomic.Int64
	tr := &http.Transport{DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
		dials.Add(1)
		return (&net.Dialer{}).DialContext(ctx, network, addr)
	}}
	client := &http.Client{Transport: tr}
	for range 3 {
		if _, err := get(client, url+"/work?ms=1"); err != nil {
			t.Fatal(err)
		}
	}
	if dials.Load() != 1 {
		t.Fatalf("dials = %d, want one kept-alive connection", dials.Load())
	}
	cancel()
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	// Shutdown closed the idle connection, so the client has to dial again and is refused.
	if _, err := get(client, url+"/work?ms=1"); err == nil {
		t.Fatal("the kept-alive connection still reached blue after the drain")
	}
	if dials.Load() < 2 {
		t.Fatal("the client reused a connection Shutdown should have closed")
	}
}
