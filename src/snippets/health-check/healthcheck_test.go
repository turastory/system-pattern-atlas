package healthcheck

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func serve(c *Checker, handler http.HandlerFunc) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	handler(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	return rec
}

func TestReadyPassesWhenEveryDependencyAnswers(t *testing.T) {
	c := &Checker{Checks: map[string]Check{
		"db":    func(context.Context) error { return nil },
		"cache": func(context.Context) error { return nil },
	}}
	if rec := serve(c, c.Ready); rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
}

func TestReadyFailsAndNamesTheBrokenDependency(t *testing.T) {
	c := &Checker{Checks: map[string]Check{
		"db":    func(context.Context) error { return errors.New("connection refused") },
		"cache": func(context.Context) error { return nil },
	}}
	rec := serve(c, c.Ready)
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), `"db"`) {
		t.Fatalf("status %d body %s", rec.Code, rec.Body.String())
	}
}

func TestReadyTimesOutASlowDependency(t *testing.T) {
	c := &Checker{Timeout: 20 * time.Millisecond, Checks: map[string]Check{
		"db": func(ctx context.Context) error {
			select {
			case <-time.After(time.Second):
				return nil
			case <-ctx.Done():
				return ctx.Err()
			}
		},
	}}
	start := time.Now()
	if failed := c.Run(context.Background()); len(failed) != 1 || failed[0] != "db" {
		t.Fatalf("failed %v", failed)
	}
	if time.Since(start) > 500*time.Millisecond {
		t.Fatal("waited for the slow dependency")
	}
}

func TestLiveIgnoresDependencies(t *testing.T) {
	c := &Checker{Checks: map[string]Check{
		"db": func(context.Context) error { return errors.New("down") },
	}}
	if rec := serve(c, c.Live); rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
}
