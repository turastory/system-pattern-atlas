package probes

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func status(t *testing.T, a *App, path string) int {
	t.Helper()
	mux := http.NewServeMux()
	a.Routes(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec.Code
}

func TestNothingPassesBeforeStart(t *testing.T) {
	a := &App{}
	for _, path := range []string{"/startupz", "/livez", "/readyz"} {
		if got := status(t, a, path); got != http.StatusServiceUnavailable {
			t.Fatalf("%s: %d", path, got)
		}
	}
	a.Started()
	for _, path := range []string{"/startupz", "/livez", "/readyz"} {
		if got := status(t, a, path); got != http.StatusOK {
			t.Fatalf("%s after start: %d", path, got)
		}
	}
}

func TestDependencyOutageFailsReadinessOnly(t *testing.T) {
	down := errors.New("connection refused")
	a := &App{Dependencies: []Dependency{func(context.Context) error { return down }}}
	a.Started()
	if got := status(t, a, "/readyz"); got != http.StatusServiceUnavailable {
		t.Fatalf("/readyz: %d", got)
	}
	if got := status(t, a, "/livez"); got != http.StatusOK {
		t.Fatalf("/livez must not restart the app for a dependency: %d", got)
	}
}

func TestDrainFailsReadiness(t *testing.T) {
	a := &App{}
	a.Started()
	a.Drain()
	if got := status(t, a, "/readyz"); got != http.StatusServiceUnavailable {
		t.Fatalf("/readyz while draining: %d", got)
	}
	if got := status(t, a, "/livez"); got != http.StatusOK {
		t.Fatalf("/livez while draining: %d", got)
	}
}
