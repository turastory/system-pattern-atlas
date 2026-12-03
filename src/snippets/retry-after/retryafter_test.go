package retryafter

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestParse(t *testing.T) {
	now := time.Date(1999, 12, 31, 23, 57, 59, 0, time.UTC)
	cases := []struct {
		value string
		want  time.Duration
		ok    bool
	}{
		{"120", 2 * time.Minute, true},
		{"Fri, 31 Dec 1999 23:59:59 GMT", 2 * time.Minute, true},
		{"Friday, 31-Dec-99 23:59:59 GMT", 2 * time.Minute, true},
		{"Fri Dec 31 23:59:59 1999", 2 * time.Minute, true},
		{"Fri, 31 Dec 1999 23:00:00 GMT", 0, true},
		{"-1", 0, false},
		{"soon", 0, false},
		{"", 0, false},
	}
	for _, c := range cases {
		got, ok := Parse(c.value, now)
		if got != c.want || ok != c.ok {
			t.Errorf("Parse(%q) = %v, %v; want %v, %v", c.value, got, ok, c.want, c.ok)
		}
	}
}

var policy = Policy{MaxAttempts: 4, Base: 250 * time.Millisecond, Max: 2 * time.Second, MaxRetryAfter: 20 * time.Second}

// server answers the first `limited` requests with status and Retry-After header, then 200.
func server(t *testing.T, limited int, status int, header string) (*httptest.Server, *int) {
	t.Helper()
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if calls <= limited {
			if header != "" {
				w.Header().Set("Retry-After", header)
			}
			w.WriteHeader(status)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(srv.Close)
	return srv, &calls
}

func run(t *testing.T, srv *httptest.Server) (int, []time.Duration) {
	t.Helper()
	var waits []time.Duration
	resp, err := Do(srv.Client(), func() (*http.Request, error) {
		return http.NewRequest(http.MethodGet, srv.URL, nil)
	}, policy, func(d time.Duration) { waits = append(waits, d) })
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	return resp.StatusCode, waits
}

func TestWaitsWhatRetryAfterSays(t *testing.T) {
	srv, calls := server(t, 1, http.StatusTooManyRequests, "3")
	status, waits := run(t, srv)
	if status != 200 || *calls != 2 || len(waits) != 1 || waits[0] != 3*time.Second {
		t.Fatalf("status %d, calls %d, waits %v; want 200, 2, [3s]", status, *calls, waits)
	}
}

func TestBacksOffExponentiallyWithoutTheHeader(t *testing.T) {
	srv, calls := server(t, 10, http.StatusServiceUnavailable, "")
	status, waits := run(t, srv)
	want := []time.Duration{250 * time.Millisecond, 500 * time.Millisecond, time.Second}
	if status != 503 || *calls != 4 || len(waits) != 3 {
		t.Fatalf("status %d, calls %d, waits %v", status, *calls, waits)
	}
	for i := range want {
		if waits[i] != want[i] {
			t.Fatalf("waits %v, want %v", waits, want)
		}
	}
}

func TestIgnoresARetryAfterOverTheCap(t *testing.T) {
	srv, _ := server(t, 1, http.StatusTooManyRequests, "60")
	_, waits := run(t, srv)
	if len(waits) != 1 || waits[0] != 250*time.Millisecond {
		t.Fatalf("waits %v, want [250ms]", waits)
	}
}

func TestUnavailableRoundsUp(t *testing.T) {
	now := time.Unix(0, 0)
	rec := httptest.NewRecorder()
	Unavailable(rec, now.Add(2001*time.Millisecond), now)
	if rec.Code != 503 || rec.Header().Get("Retry-After") != "3" {
		t.Fatalf("got %d Retry-After %q; want 503, 3", rec.Code, rec.Header().Get("Retry-After"))
	}
}
