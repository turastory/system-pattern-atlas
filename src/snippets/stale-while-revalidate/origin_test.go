package stalewhilerevalidate

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCacheControl(t *testing.T) {
	cases := []struct {
		policy Policy
		want   string
	}{
		{Policy{MaxAge: 2 * time.Second}, "max-age=2"},
		{Policy{MaxAge: 2 * time.Second, StaleWhileRevalidate: 4 * time.Second}, "max-age=2, stale-while-revalidate=4"},
		{Policy{MaxAge: 2 * time.Second, StaleIfError: 30 * time.Second}, "max-age=2, stale-if-error=30"},
	}
	for _, c := range cases {
		if got := c.policy.CacheControl(); got != c.want {
			t.Errorf("CacheControl() = %q, want %q", got, c.want)
		}
	}
}

func TestHandlerSendsThePolicyWithTheBody(t *testing.T) {
	h := Handler(Policy{MaxAge: 2 * time.Second, StaleWhileRevalidate: 4 * time.Second},
		func(*http.Request) (string, error) { return "v1", nil })
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/swr/item", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "v1" {
		t.Fatalf("got %d %q", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "max-age=2, stale-while-revalidate=4" {
		t.Fatalf("Cache-Control = %q", got)
	}
}

func TestHandlerMarksErrorsNoStore(t *testing.T) {
	h := Handler(Policy{MaxAge: 2 * time.Second, StaleIfError: 30 * time.Second},
		func(*http.Request) (string, error) { return "", errors.New("down") })
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/sie/item", nil))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("code = %d", rec.Code)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q", got)
	}
}
