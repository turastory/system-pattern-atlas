package structuredlogging

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func lines(t *testing.T, buf *bytes.Buffer) []map[string]any {
	t.Helper()
	var out []map[string]any
	for _, l := range strings.Split(strings.TrimSpace(buf.String()), "\n") {
		var m map[string]any
		if err := json.Unmarshal([]byte(l), &m); err != nil {
			t.Fatalf("not one JSON object per line: %q: %v", l, err)
		}
		out = append(out, m)
	}
	return out
}

func TestMiddlewareWritesOneLineWithFixedAndAddedFields(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&buf, nil))
	h := Middleware(logger, "/checkout", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		AddAttrs(r.Context(), slog.String("user_id", "u0042"))
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/checkout?cart=7", nil))

	got := lines(t, &buf)
	if len(got) != 1 {
		t.Fatalf("lines = %d, want 1", len(got))
	}
	l := got[0]
	if l["msg"] != "request" || l["level"] != "ERROR" || l["route"] != "/checkout" ||
		l["status"] != float64(503) || l["user_id"] != "u0042" || l["method"] != "POST" {
		t.Fatalf("line = %v", l)
	}
	if id, _ := l["request_id"].(string); len(id) != 32 || rec.Header().Get(RequestIDHeader) != id {
		t.Fatalf("request_id %q, response header %q", id, rec.Header().Get(RequestIDHeader))
	}
}

func TestRequestIDIsKeptAndPropagatedDownstream(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&buf, nil))
	downstream := httptest.NewServer(Middleware(logger, "/reserve", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {})))
	defer downstream.Close()

	front := Middleware(logger, "/checkout", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		req, _ := http.NewRequestWithContext(r.Context(), "POST", downstream.URL+"/reserve", nil)
		Propagate(req)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Error(err)
			return
		}
		res.Body.Close()
	}))
	req := httptest.NewRequest("POST", "/checkout", nil)
	req.Header.Set(RequestIDHeader, "abc123")
	front.ServeHTTP(httptest.NewRecorder(), req)

	got := lines(t, &buf)
	if len(got) != 2 {
		t.Fatalf("lines = %d, want 2", len(got))
	}
	for _, l := range got {
		if l["request_id"] != "abc123" {
			t.Fatalf("request_id = %v in %v", l["request_id"], l)
		}
	}
	if got[0]["route"] != "/reserve" || got[1]["route"] != "/checkout" {
		t.Fatalf("routes = %v, %v", got[0]["route"], got[1]["route"])
	}
}

func TestUserInputWithANewlineStaysInOneLine(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&buf, nil))
	forged := "x\n2026-12-06T10:09:41.500Z GET /checkout from u0666 returned 503 in 9ms"
	h := Middleware(logger, "/search", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		AddAttrs(r.Context(), slog.String("q", forged))
	}))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/search", nil))

	if n := strings.Count(strings.TrimSpace(buf.String()), "\n"); n != 0 {
		t.Fatalf("newlines in the file = %d, want 0: %s", n, buf.String())
	}
	if got := lines(t, &buf)[0]["q"]; got != forged {
		t.Fatalf("q = %q", got)
	}
}

func TestOutsideMiddlewareHelpersDoNothing(t *testing.T) {
	req := httptest.NewRequest("GET", "/", nil)
	AddAttrs(req.Context(), slog.String("k", "v"))
	Propagate(req)
	if RequestID(req.Context()) != "" || req.Header.Get(RequestIDHeader) != "" {
		t.Fatal("expected no request ID outside Middleware")
	}
}
