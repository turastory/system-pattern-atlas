package reverseproxy

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

// backend answers "<name> <host> <X-Forwarded-For> <X-Forwarded-Proto>".
func backend(t *testing.T, name string) *url.URL {
	t.Helper()
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, strings.Join([]string{
			name, r.Host, r.Header.Get("X-Forwarded-For"), r.Header.Get("X-Forwarded-Proto"),
		}, " "))
	}))
	t.Cleanup(s.Close)
	u, _ := url.Parse(s.URL)
	return u
}

func call(t *testing.T, h http.Handler, host, path, xff string) (int, string) {
	t.Helper()
	req := httptest.NewRequest("GET", "http://"+host+path, nil)
	req.RemoteAddr = "192.0.2.10:51000"
	if xff != "" {
		req.Header.Set("X-Forwarded-For", xff)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code, rec.Body.String()
}

func TestRoutesByHostAndPath(t *testing.T) {
	a, b := backend(t, "a"), backend(t, "b")
	h := NewRouter([]Route{
		{Host: "shop.example", PathPrefix: "/api/", Target: a},
		{Host: "shop.example", PathPrefix: "/", Target: b},
		{Host: "img.example", PathPrefix: "/", Target: b},
	})
	cases := []struct{ host, path, want string }{
		{"shop.example", "/api/cart", "a shop.example"},
		{"shop.example", "/index.html", "b shop.example"},
		{"img.example:8080", "/logo.png", "b img.example:8080"},
	}
	for _, c := range cases {
		if code, body := call(t, h, c.host, c.path, ""); code != 200 || !strings.HasPrefix(body, c.want) {
			t.Errorf("%s%s: %d %q, want %q", c.host, c.path, code, body, c.want)
		}
	}
	if code, _ := call(t, h, "other.example", "/", ""); code != http.StatusNotFound {
		t.Errorf("unknown host: %d, want 404", code)
	}
}

func TestDropsTheClientsForwardedFor(t *testing.T) {
	h := NewRouter([]Route{{PathPrefix: "/", Target: backend(t, "a")}})
	_, body := call(t, h, "shop.example", "/", "203.0.113.7")
	if got := strings.Fields(body); got[2] != "192.0.2.10" || got[3] != "http" {
		t.Fatalf("backend saw %q, want only the peer address and proto http", body)
	}
}

func TestClientIPCountsTrustedProxiesFromTheRight(t *testing.T) {
	req := httptest.NewRequest("GET", "/", nil)
	req.RemoteAddr = "10.0.0.2:40000" // the proxy in front of this backend
	req.Header.Set("X-Forwarded-For", "203.0.113.7, 198.51.100.4")
	cases := map[int]string{0: "10.0.0.2", 1: "198.51.100.4", 2: "203.0.113.7", 5: "203.0.113.7"}
	for trusted, want := range cases {
		if got := ClientIP(req, trusted); got != want {
			t.Errorf("trusted %d: %s, want %s", trusted, got, want)
		}
	}
}
