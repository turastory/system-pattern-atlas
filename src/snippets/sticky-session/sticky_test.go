package stickysession

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// named answers with its own name, like a backend that keeps sessions in memory would answer
// only for clients it has seen.
func named(name string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("X-Backend", name)
	})
}

func send(s *Sticky, cookie *http.Cookie) (string, *http.Cookie) {
	req := httptest.NewRequest("GET", "/me", nil)
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, req)
	var set *http.Cookie
	if cs := rec.Result().Cookies(); len(cs) > 0 {
		set = cs[0]
	}
	return rec.Header().Get("X-Backend"), set
}

func TestPinsWithCookie(t *testing.T) {
	s := New("srv_id")
	for _, n := range []string{"a", "b", "c"} {
		s.Add(n, named(n))
	}
	first, cookie := send(s, nil)
	if cookie == nil || cookie.Value != first {
		t.Fatalf("first answer from %q set cookie %v", first, cookie)
	}
	for i := 0; i < 10; i++ {
		if got, set := send(s, cookie); got != first || set != nil {
			t.Fatalf("request %d went to %q (cookie %v), want %q", i, got, set, first)
		}
	}
}

func TestRepinsWhenBackendRemoved(t *testing.T) {
	s := New("srv_id")
	for _, n := range []string{"a", "b", "c"} {
		s.Add(n, named(n))
	}
	_, cookie := send(s, nil)
	s.Remove(cookie.Value)
	got, set := send(s, cookie)
	if got == cookie.Value || set == nil || set.Value != got {
		t.Fatalf("after removing %q: went to %q, cookie %v", cookie.Value, got, set)
	}
}

func TestNewBackendGetsOnlyNewClients(t *testing.T) {
	s := New("srv_id")
	for _, n := range []string{"a", "b"} {
		s.Add(n, named(n))
	}
	var cookies []*http.Cookie
	for i := 0; i < 4; i++ {
		_, c := send(s, nil)
		cookies = append(cookies, c)
	}
	s.Add("c", named("c"))
	for _, c := range cookies {
		if got, _ := send(s, c); got == "c" {
			t.Fatalf("a client pinned to %q moved to the new backend", c.Value)
		}
	}
	seen := map[string]bool{}
	for i := 0; i < 3; i++ {
		got, _ := send(s, nil)
		seen[got] = true
	}
	if !seen["c"] {
		t.Fatalf("new clients never reached c: %v", seen)
	}
}
