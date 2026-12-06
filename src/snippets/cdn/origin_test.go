package cdn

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
		{Policy{MaxAge: 300 * time.Second}, "max-age=300"},
		{Policy{SMaxAge: 60 * time.Second}, "public, max-age=0, s-maxage=60"},
		{Policy{Private: true, MaxAge: 60 * time.Second}, "private, max-age=60"},
		{Policy{Private: true, SMaxAge: 60 * time.Second}, "private, max-age=0"},
		{Policy{NoStore: true, MaxAge: 60 * time.Second}, "no-store"},
	}
	for _, c := range cases {
		if got := c.policy.CacheControl(); got != c.want {
			t.Errorf("CacheControl(%+v) = %q, want %q", c.policy, got, c.want)
		}
	}
}

func TestHandlerSendsThePolicyAndVary(t *testing.T) {
	h := Handler(Policy{MaxAge: 60 * time.Second, Vary: []string{"Accept-Language"}},
		func(*http.Request) (string, error) { return "v1", nil })
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/cc/vary", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "v1" {
		t.Fatalf("got %d %q", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "max-age=60" {
		t.Errorf("Cache-Control = %q", got)
	}
	if got := rec.Header().Get("Vary"); got != "Accept-Language" {
		t.Errorf("Vary = %q", got)
	}
}

func TestHandlerMarksErrorsNoStore(t *testing.T) {
	h := Handler(Policy{MaxAge: 300 * time.Second},
		func(*http.Request) (string, error) { return "", errors.New("down") })
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/item/a", nil))
	if rec.Code != http.StatusInternalServerError || rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("got %d %q", rec.Code, rec.Header().Get("Cache-Control"))
	}
	if rec.Header().Get("Vary") != "" {
		t.Errorf("Vary on an error = %q", rec.Header().Get("Vary"))
	}
}

func TestVersionedNameChangesWithTheContent(t *testing.T) {
	v1 := VersionedName("app.js", []byte("console.log(1)"))
	v2 := VersionedName("app.js", []byte("console.log(2)"))
	if v1 == v2 {
		t.Fatalf("same name for different content: %s", v1)
	}
	if v1 != VersionedName("app.js", []byte("console.log(1)")) {
		t.Fatalf("name is not stable")
	}
	if len(v1) != len("app.12345678.js") || v1[:4] != "app." || v1[len(v1)-3:] != ".js" {
		t.Fatalf("unexpected shape %s", v1)
	}
}
