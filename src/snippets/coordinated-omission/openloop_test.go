package openloop

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sync"
	"testing"
	"time"
)

// pausing serves in about no time, except while paused.
type pausing struct{ mu sync.RWMutex }

func (p *pausing) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	p.mu.RLock()
	defer p.mu.RUnlock()
	_, _ = io.WriteString(w, "ok")
}

func (p *pausing) pause(d time.Duration) {
	p.mu.Lock()
	time.Sleep(d)
	p.mu.Unlock()
}

func get(url string) func(context.Context) error {
	return func(ctx context.Context) error {
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			return err
		}
		_, _ = io.Copy(io.Discard, resp.Body)
		return resp.Body.Close()
	}
}

func TestRunKeepsSendingThroughAPause(t *testing.T) {
	server := &pausing{}
	ts := httptest.NewServer(server)
	defer ts.Close()
	go func() {
		time.Sleep(200 * time.Millisecond)
		server.pause(300 * time.Millisecond)
	}()
	samples := Run(context.Background(), 200, time.Second, get(ts.URL))
	if len(samples) != 200 {
		t.Fatalf("samples = %d, want 200", len(samples))
	}
	slow := 0
	for _, s := range samples {
		if s.Err != nil {
			t.Fatal(s.Err)
		}
		if s.Latency() > 100*time.Millisecond {
			slow++
		}
	}
	// About 60 requests are due during the 300 ms pause; most of them wait over 100 ms.
	if slow < 30 {
		t.Fatalf("slow = %d, want the requests due during the pause", slow)
	}
}

func TestRunStopsWithTheContext(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	samples := Run(ctx, 100, time.Second, func(context.Context) error { return nil })
	if len(samples) == 0 || len(samples) > 20 {
		t.Fatalf("samples = %d, want about 10", len(samples))
	}
}

func TestCorrect(t *testing.T) {
	got := Correct([]time.Duration{time.Millisecond, 30 * time.Millisecond}, 8*time.Millisecond)
	want := []time.Duration{time.Millisecond, 30 * time.Millisecond, 22 * time.Millisecond, 14 * time.Millisecond}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}
