package fencingtoken

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func put(t *testing.T, s *Store, key, token, body string) int {
	t.Helper()
	req := httptest.NewRequest(http.MethodPut, "/"+key, strings.NewReader(body))
	if token != "" {
		req.Header.Set(TokenHeader, token)
	}
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, req)
	return rec.Code
}

func TestRefusesLowerToken(t *testing.T) {
	var written []string
	s := NewStore(func(key string, body []byte) error {
		written = append(written, string(body))
		return nil
	})
	// The recorded fenced run: B writes with token 7, then A comes back with token 6.
	if code := put(t, s, "doc", "7", "B"); code != http.StatusNoContent {
		t.Fatalf("B: %d", code)
	}
	if code := put(t, s, "doc", "6", "A"); code != http.StatusConflict {
		t.Fatalf("A: %d", code)
	}
	body, fence, _ := s.Get("/doc")
	if string(body) != "B" || fence != 7 {
		t.Fatalf("doc = %q fence %d", body, fence)
	}
	if strings.Join(written, ",") != "B" {
		t.Fatalf("resource saw %v", written)
	}
}

func TestSameTokenAndMissingToken(t *testing.T) {
	s := NewStore(func(string, []byte) error { return nil })
	if put(t, s, "doc", "7", "one") != http.StatusNoContent || put(t, s, "doc", "7", "two") != http.StatusNoContent {
		t.Fatal("the same holder could not write twice")
	}
	if code := put(t, s, "doc", "", "x"); code != http.StatusBadRequest {
		t.Fatalf("no token: %d", code)
	}
	req := httptest.NewRequest(http.MethodGet, "/doc", nil)
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("GET: %d", rec.Code)
	}
}
