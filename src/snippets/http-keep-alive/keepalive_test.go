package httpkeepalive

import (
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func serve(t *testing.T, idle time.Duration) (*httptest.Server, *ConnCounter) {
	t.Helper()
	counter := &ConnCounter{}
	s := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		_, _ = io.WriteString(w, "ok")
	}))
	s.Config = NewServer("", s.Config.Handler, idle, counter)
	s.Start()
	t.Cleanup(s.Close)
	return s, counter
}

// get reads the body to the end and closes it, so the Transport can reuse the connection.
func get(t *testing.T, client *http.Client, url string) {
	t.Helper()
	resp, err := client.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	_ = resp.Body.Close()
}

func TestSequentialRequestsShareOneConnection(t *testing.T) {
	s, counter := serve(t, time.Minute)
	client := &http.Client{Transport: NewTransport(TransportOptions{Concurrency: 1, ServerIdle: time.Minute, Margin: time.Second})}
	for range 20 {
		get(t, client, s.URL)
	}
	if got := counter.Opened(); got != 1 {
		t.Fatalf("opened %d connections, want 1", got)
	}
}

func TestDisableKeepAlivesOpensOneConnectionPerRequest(t *testing.T) {
	s, counter := serve(t, time.Minute)
	transport := NewTransport(TransportOptions{Concurrency: 1, ServerIdle: time.Minute})
	transport.DisableKeepAlives = true
	client := &http.Client{Transport: transport}
	for range 20 {
		get(t, client, s.URL)
	}
	if got := counter.Opened(); got != 20 {
		t.Fatalf("opened %d connections, want 20", got)
	}
}

// burst runs workers goroutines of rounds requests each and returns the connections opened.
func burst(t *testing.T, transport *http.Transport, workers, rounds int) int64 {
	s, counter := serve(t, time.Minute)
	client := &http.Client{Transport: transport}
	var wg sync.WaitGroup
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for range rounds {
				get(t, client, s.URL)
			}
		}()
	}
	wg.Wait()
	return counter.Opened()
}

func TestPoolSizedForConcurrencyOpensFewerConnections(t *testing.T) {
	small := http.DefaultTransport.(*http.Transport).Clone() // MaxIdleConnsPerHost 0, so 2
	sized := NewTransport(TransportOptions{Concurrency: 16, ServerIdle: time.Minute, Margin: time.Second})
	defaultOpened := burst(t, small, 16, 20)
	sizedOpened := burst(t, sized, 16, 20)
	if sizedOpened >= defaultOpened {
		t.Fatalf("sized pool opened %d, default %d; want fewer", sizedOpened, defaultOpened)
	}
}

func TestClientDropsIdleConnectionsBeforeTheServer(t *testing.T) {
	if got := ClientIdleTimeout(75*time.Second, 5*time.Second); got != 70*time.Second {
		t.Fatalf("got %v", got)
	}
	if got := ClientIdleTimeout(time.Second, 2*time.Second); got != 500*time.Millisecond {
		t.Fatalf("got %v, want half of the server's", got)
	}
	transport := NewTransport(TransportOptions{Concurrency: 4, ServerIdle: time.Second, Margin: 500 * time.Millisecond})
	if transport.IdleConnTimeout != 500*time.Millisecond || transport.MaxIdleConnsPerHost != 4 {
		t.Fatalf("idle %v, per host %d", transport.IdleConnTimeout, transport.MaxIdleConnsPerHost)
	}
}
