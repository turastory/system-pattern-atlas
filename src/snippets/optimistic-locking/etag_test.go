package optimisticlocking

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

func do(t *testing.T, h http.Handler, method, ifMatch, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, "/documents/42", strings.NewReader(body))
	if ifMatch != "" {
		req.Header.Set("If-Match", ifMatch)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestGetReturnsTheVersionAsAStrongETag(t *testing.T) {
	store := NewMemStore()
	store.Put("42", []byte("draft"))
	rec := do(t, Handler(store), "GET", "", "")
	if rec.Code != 200 || rec.Header().Get("ETag") != `"v1"` || rec.Body.String() != "draft" {
		t.Fatalf("got %d %q %q", rec.Code, rec.Header().Get("ETag"), rec.Body.String())
	}
}

func TestSecondWriterWithTheSameETagGets412(t *testing.T) {
	store := NewMemStore()
	store.Put("42", []byte("draft"))
	h := Handler(store)
	tag := do(t, h, "GET", "", "").Header().Get("ETag")

	first := do(t, h, "PUT", tag, "A")
	if first.Code != http.StatusNoContent || first.Header().Get("ETag") != `"v2"` {
		t.Fatalf("first PUT: %d %q", first.Code, first.Header().Get("ETag"))
	}
	second := do(t, h, "PUT", tag, "B")
	if second.Code != http.StatusPreconditionFailed || second.Header().Get("ETag") != `"v2"` {
		t.Fatalf("second PUT: %d %q", second.Code, second.Header().Get("ETag"))
	}
	if body, _, _ := store.Get("42"); string(body) != "A" {
		t.Fatalf("body = %q, want A (B must not overwrite it)", body)
	}

	// The loser reads again and retries with the new ETag.
	retry := do(t, h, "PUT", do(t, h, "GET", "", "").Header().Get("ETag"), "B")
	if retry.Code != http.StatusNoContent || retry.Header().Get("ETag") != `"v3"` {
		t.Fatalf("retry: %d %q", retry.Code, retry.Header().Get("ETag"))
	}
}

func TestPutWithoutASpecificETagGets428(t *testing.T) {
	store := NewMemStore()
	store.Put("42", []byte("draft"))
	for _, tag := range []string{"", "*"} {
		if rec := do(t, Handler(store), "PUT", tag, "A"); rec.Code != http.StatusPreconditionRequired {
			t.Fatalf("If-Match %q: got %d, want 428", tag, rec.Code)
		}
	}
}

func TestWeakOrForeignTagsNeverMatch(t *testing.T) {
	store := NewMemStore()
	store.Put("42", []byte("draft"))
	h := Handler(store)
	for _, tag := range []string{`W/"v1"`, `"abc"`} {
		if rec := do(t, h, "PUT", tag, "A"); rec.Code != http.StatusPreconditionFailed {
			t.Fatalf("If-Match %s: got %d, want 412", tag, rec.Code)
		}
	}
}

func TestConcurrentWritersWithOneETagHaveExactlyOneWinner(t *testing.T) {
	store := NewMemStore()
	store.Put("42", []byte("draft"))
	h := Handler(store)
	var mu sync.Mutex
	codes := map[int]int{}
	var wg sync.WaitGroup
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rec := do(t, h, "PUT", `"v1"`, "x")
			mu.Lock()
			codes[rec.Code]++
			mu.Unlock()
		}()
	}
	wg.Wait()
	if codes[http.StatusNoContent] != 1 || codes[http.StatusPreconditionFailed] != 15 {
		t.Fatalf("codes = %v", codes)
	}
}
