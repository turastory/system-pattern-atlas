package decorator

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// hang makes an attempt wait until its request's context ends.
const hang = -1

// backend answers by a repeating script of status codes (or hang) and records what it saw.
type backend struct {
	script []int

	mu     sync.Mutex
	tries  int
	auth   []string
	bodies []string
}

func (b *backend) RoundTrip(req *http.Request) (*http.Response, error) {
	b.mu.Lock()
	step := b.script[b.tries%len(b.script)]
	b.tries++
	b.auth = append(b.auth, req.Header.Get("Authorization"))
	if req.Body != nil {
		body, _ := io.ReadAll(req.Body)
		b.bodies = append(b.bodies, string(body))
	}
	b.mu.Unlock()
	if step == hang {
		<-req.Context().Done()
		return nil, req.Context().Err()
	}
	return &http.Response{StatusCode: step, Body: io.NopCloser(strings.NewReader("ok"))}, nil
}

func get(t *testing.T, rt http.RoundTripper) (*http.Response, error) {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, "http://api.test/orders", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := rt.RoundTrip(req)
	if resp != nil {
		resp.Body.Close()
	}
	return resp, err
}

func TestLoggingOutsideAuthNeverSeesTheToken(t *testing.T) {
	for _, tc := range []struct {
		name  string
		mws   func(io.Writer) []Middleware
		leaks int
	}{
		{"logging outside", func(w io.Writer) []Middleware { return []Middleware{Logging(w), Auth("s3cr3t")} }, 0},
		{"logging inside", func(w io.Writer) []Middleware { return []Middleware{Auth("s3cr3t"), Logging(w)} }, 10},
	} {
		var log bytes.Buffer
		b := &backend{script: []int{200}}
		rt := Chain(b, tc.mws(&log)...)
		for i := 0; i < 10; i++ {
			if _, err := get(t, rt); err != nil {
				t.Fatal(err)
			}
		}
		if got := strings.Count(log.String(), "s3cr3t"); got != tc.leaks {
			t.Errorf("%s: token in %d log lines, want %d", tc.name, got, tc.leaks)
		}
		for _, h := range b.auth {
			if h != "Bearer s3cr3t" {
				t.Fatalf("%s: backend saw %q", tc.name, h)
			}
		}
	}
}

func TestMetricsCountCallsOutsideRetryAndAttemptsInside(t *testing.T) {
	for _, tc := range []struct {
		name    string
		outside bool
		counted int64
	}{{"metrics outside retry", true, 10}, {"metrics inside retry", false, 30}} {
		var n atomic.Int64
		b := &backend{script: []int{503, 503, 200}}
		mws := []Middleware{Metrics(&n), Retry(3, 0)}
		if !tc.outside {
			mws[0], mws[1] = mws[1], mws[0]
		}
		rt := Chain(b, mws...)
		for i := 0; i < 10; i++ {
			resp, err := get(t, rt)
			if err != nil || resp.StatusCode != 200 {
				t.Fatalf("%s: call %d: %v %v", tc.name, i, resp, err)
			}
		}
		if n.Load() != tc.counted || b.tries != 30 {
			t.Errorf("%s: counted %d, backend saw %d; want %d and 30", tc.name, n.Load(), b.tries, tc.counted)
		}
	}
}

// The outcome doesn't depend on timing: a hanging attempt waits for its own deadline.
func TestTimeoutOutsideRetryEndsTheWholeCall(t *testing.T) {
	for _, tc := range []struct {
		name     string
		mws      []Middleware
		attempts int
		ok       bool
	}{
		{"timeout outside retry", []Middleware{Timeout(20 * time.Millisecond), Retry(3, 0)}, 1, false},
		{"retry outside timeout", []Middleware{Retry(3, 0), Timeout(20 * time.Millisecond)}, 3, true},
	} {
		b := &backend{script: []int{hang, hang, 200}}
		resp, err := get(t, Chain(b, tc.mws...))
		if tc.ok && (err != nil || resp.StatusCode != 200) {
			t.Errorf("%s: %v %v, want 200", tc.name, resp, err)
		}
		if !tc.ok && !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("%s: err %v, want deadline exceeded", tc.name, err)
		}
		if b.tries != tc.attempts {
			t.Errorf("%s: %d attempts, want %d", tc.name, b.tries, tc.attempts)
		}
	}
}

func TestRetryReplaysTheBodyAndLeavesTheRequestAlone(t *testing.T) {
	b := &backend{script: []int{503, 200}}
	req, _ := http.NewRequest(http.MethodPost, "http://api.test/orders", strings.NewReader(`{"sku":"A1"}`))
	resp, err := Chain(b, Retry(3, 0), Auth("s3cr3t")).RoundTrip(req)
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("%v %v", resp, err)
	}
	if strings.Join(b.bodies, "|") != `{"sku":"A1"}|{"sku":"A1"}` {
		t.Errorf("bodies %q", b.bodies)
	}
	if req.Header.Get("Authorization") != "" {
		t.Errorf("Auth changed the caller's request")
	}
}

func BenchmarkLayers(b *testing.B) {
	resp := &http.Response{StatusCode: 200, Body: http.NoBody}
	base := roundTripFunc(func(*http.Request) (*http.Response, error) { return resp, nil })
	req, _ := http.NewRequest(http.MethodGet, "http://api.test/orders", nil)
	pass := func(next http.RoundTripper) http.RoundTripper {
		return roundTripFunc(func(r *http.Request) (*http.Response, error) { return next.RoundTrip(r) })
	}
	for _, layers := range []int{0, 1, 4} {
		mws := make([]Middleware, layers)
		for i := range mws {
			mws[i] = pass
		}
		rt := Chain(base, mws...)
		b.Run(fmt.Sprintf("layers=%d", layers), func(b *testing.B) {
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				_, _ = rt.RoundTrip(req)
			}
		})
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
