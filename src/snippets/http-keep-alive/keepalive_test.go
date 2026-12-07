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
	return serveWithDelay(t, idle, 0)
}

// serveWithDelay holds each request for delay, so concurrent requests overlap on any scheduler.
func serveWithDelay(t *testing.T, idle, delay time.Duration) (*httptest.Server, *ConnCounter) {
	t.Helper()
	counter := &ConnCounter{}
	s := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(delay)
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

// burst runs rounds of workers concurrent requests. Each round waits for the previous one to
// finish, so the pool size decides how many idle connections the next round can reuse.
func burst(t *testing.T, transport *http.Transport, workers, rounds int) int64 {
	s, counter := serveWithDelay(t, time.Minute, 20*time.Millisecond)
	client := &http.Client{Transport: transport}
	for range rounds {
		var wg sync.WaitGroup
		for range workers {
			wg.Add(1)
			go func() {
				defer wg.Done()
				get(t, client, s.URL)
			}()
		}
		wg.Wait()
	}
	return counter.Opened()
}

func TestPoolSizedForConcurrencyOpensFewerConnections(t *testing.T) {
	small := http.DefaultTransport.(*http.Transport).Clone() // MaxIdleConnsPerHost 0, so 2
	sized := NewTransport(TransportOptions{Concurrency: 16, ServerIdle: time.Minute, Margin: time.Second})
	defaultOpened := burst(t, small, 16, 20)
	sizedOpened := burst(t, sized, 16, 20)
	// The default pool keeps 2 idle connections, so each round dials about 14 new ones.
	if sizedOpened*4 >= defaultOpened {
		t.Fatalf("sized pool opened %d, default %d; want far fewer", sizedOpened, defaultOpened)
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
