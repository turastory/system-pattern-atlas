package idempotency

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// memStore follows idempotency_keys.sql in memory; time.Now stands in for now().
type memStore struct {
	mu   sync.Mutex
	rows map[string]*Record
}

func newMemStore() *memStore { return &memStore{rows: map[string]*Record{}} }

func (s *memStore) Insert(_ context.Context, scope, key, fp string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.rows[scope+"\x00"+key]; ok {
		return false, nil
	}
	now := time.Now()
	s.rows[scope+"\x00"+key] = &Record{Fingerprint: fp, CreatedAt: now, LockedAt: now}
	return true, nil
}

func (s *memStore) Get(_ context.Context, scope, key string) (*Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec, ok := s.rows[scope+"\x00"+key]; ok {
		copy := *rec
		return &copy, nil
	}
	return nil, nil
}

func (s *memStore) TakeOver(_ context.Context, scope, key, fp string, opts Options) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[scope+"\x00"+key]
	if !ok {
		return false, nil
	}
	now := time.Now()
	expired := !rec.CreatedAt.After(now.Add(-opts.Retention))
	stale := rec.Fingerprint == fp && rec.Response == nil && !rec.LockedAt.After(now.Add(-opts.LockTimeout))
	if !expired && !stale {
		return false, nil
	}
	s.rows[scope+"\x00"+key] = &Record{Fingerprint: fp, CreatedAt: now, LockedAt: now}
	return true, nil
}

func (s *memStore) Complete(_ context.Context, scope, key string, resp Response) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec, ok := s.rows[scope+"\x00"+key]; ok {
		rec.LockedAt, rec.Response = time.Time{}, &resp
	}
	return nil
}

func (s *memStore) Release(_ context.Context, scope, key string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec, ok := s.rows[scope+"\x00"+key]; ok && rec.Response == nil {
		delete(s.rows, scope+"\x00"+key)
	}
	return nil
}

var opts = Options{Retention: 24 * time.Hour, LockTimeout: time.Minute}

type server struct {
	store   *memStore
	charges atomic.Int32
	gate    chan struct{} // when set, the handler waits on it
	handler http.Handler
}

func newServer() *server {
	s := &server{store: newMemStore()}
	pay := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.gate != nil {
			<-s.gate
		}
		n := s.charges.Add(1)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"id":"pay_` + string(rune('0'+n)) + `"}`))
	})
	scope := func(r *http.Request) string { return r.Header.Get("X-Account") }
	s.handler = Middleware(s.store, opts, scope, pay)
	return s
}

func (s *server) post(key, body, account string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/payments", strings.NewReader(body))
	if key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	req.Header.Set("X-Account", account)
	rec := httptest.NewRecorder()
	s.handler.ServeHTTP(rec, req)
	return rec
}

func TestRetryGetsStoredResponse(t *testing.T) {
	s := newServer()
	first := s.post(`"k-1"`, `{"amount":4200}`, "acct_1")
	retry := s.post("k-1", `{"amount":4200}`, "acct_1") // bare and quoted forms are the same key
	if first.Code != 201 || retry.Code != 201 || retry.Body.String() != first.Body.String() {
		t.Fatalf("first %d %s, retry %d %s", first.Code, first.Body, retry.Code, retry.Body)
	}
	if retry.Header().Get("Idempotent-Replayed") != "true" || first.Header().Get("Idempotent-Replayed") != "" {
		t.Fatal("only the retry is marked replayed")
	}
	if got := s.charges.Load(); got != 1 {
		t.Fatalf("charges = %d, want 1", got)
	}
}

func TestConcurrentRetryGets409(t *testing.T) {
	s := newServer()
	s.gate = make(chan struct{})
	done := make(chan *httptest.ResponseRecorder)
	go func() { done <- s.post("k-1", `{"amount":4200}`, "acct_1") }()
	for {
		if rec, _ := s.store.Get(context.Background(), "acct_1", "k-1"); rec != nil {
			break
		}
		time.Sleep(time.Millisecond)
	}
	if got := s.post("k-1", `{"amount":4200}`, "acct_1").Code; got != http.StatusConflict {
		t.Fatalf("concurrent retry = %d, want 409", got)
	}
	close(s.gate)
	if got := (<-done).Code; got != 201 {
		t.Fatalf("first = %d", got)
	}
	if got := s.post("k-1", `{"amount":4200}`, "acct_1").Header().Get("Idempotent-Replayed"); got != "true" {
		t.Fatal("a retry after the first finished should be replayed")
	}
	if got := s.charges.Load(); got != 1 {
		t.Fatalf("charges = %d, want 1", got)
	}
}

func TestDifferentPayloadGets422AndScopeSeparatesAccounts(t *testing.T) {
	s := newServer()
	s.post("k-1", `{"amount":4200}`, "acct_1")
	if got := s.post("k-1", `{"amount":9900}`, "acct_1").Code; got != http.StatusUnprocessableEntity {
		t.Fatalf("changed payload = %d, want 422", got)
	}
	if got := s.post("k-1", `{"amount":9900}`, "acct_2").Code; got != 201 {
		t.Fatalf("other account = %d, want 201", got)
	}
	if got := s.charges.Load(); got != 2 {
		t.Fatalf("charges = %d, want 2", got)
	}
}

func TestMissingKeyAndExpiry(t *testing.T) {
	s := newServer()
	if got := s.post("", `{}`, "acct_1").Code; got != http.StatusBadRequest {
		t.Fatalf("missing key = %d, want 400", got)
	}
	s.post("k-1", `{"amount":4200}`, "acct_1")
	// A day later: move the stored row back instead of the clock.
	s.store.rows["acct_1\x00k-1"].CreatedAt = time.Now().Add(-opts.Retention)
	if got := s.post("k-1", `{"amount":4200}`, "acct_1").Header().Get("Idempotent-Replayed"); got != "" {
		t.Fatal("an expired key should run again")
	}
	if got := s.charges.Load(); got != 2 {
		t.Fatalf("charges = %d, want 2", got)
	}
}

func TestDecideAndParseKey(t *testing.T) {
	now := time.Unix(100, 0)
	running := &Record{Fingerprint: "a", CreatedAt: now, LockedAt: now}
	cases := []struct {
		rec  *Record
		fp   string
		at   time.Time
		want Decision
	}{
		{nil, "a", now, Execute},
		{running, "a", now.Add(time.Second), InProgress},
		{running, "b", now.Add(time.Second), Mismatch},
		{running, "a", now.Add(opts.LockTimeout), Execute},
		{&Record{Fingerprint: "a", CreatedAt: now, Response: &Response{Status: 201}}, "a", now, Replay},
		{&Record{Fingerprint: "a", CreatedAt: now, Response: &Response{Status: 201}}, "b", now.Add(opts.Retention), Execute},
	}
	for i, c := range cases {
		if got := Decide(c.rec, c.fp, c.at, opts); got != c.want {
			t.Errorf("case %d: got %d, want %d", i, got, c.want)
		}
	}
	for header, ok := range map[string]bool{`"abc"`: true, "abc": true, `""`: false, "a b": false, strings.Repeat("x", 256): false} {
		if _, got := ParseKey(header); got != ok {
			t.Errorf("ParseKey(%q) = %v, want %v", header, got, ok)
		}
	}
}
