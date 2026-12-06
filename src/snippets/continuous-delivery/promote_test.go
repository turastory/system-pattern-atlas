package continuousdelivery

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func write(t *testing.T, dir, name, body string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestPromotesTheBuiltArtifactUnchanged(t *testing.T) {
	dir := t.TempDir()
	artifact := write(t, dir, "app-abc", "binary v1")
	want, err := Digest(artifact)
	if err != nil {
		t.Fatal(err)
	}
	stage := t.TempDir()
	if err := Promote(artifact, want, stage, "app"); err != nil {
		t.Fatal(err)
	}
	got, _ := Digest(filepath.Join(stage, "app"))
	if got != want {
		t.Fatalf("stage has %s, built %s", got, want)
	}
	info, _ := os.Stat(filepath.Join(stage, "app"))
	if info.Mode().Perm() != 0o755 {
		t.Fatalf("mode %v", info.Mode())
	}
}

func TestRefusesARebuiltArtifact(t *testing.T) {
	dir := t.TempDir()
	built, _ := Digest(write(t, dir, "app-built", "binary v1 built 10:00"))
	rebuilt := write(t, dir, "app-rebuilt", "binary v1 built 10:05")
	prod := t.TempDir()
	err := Promote(rebuilt, built, prod, "app")
	if err == nil || !strings.Contains(err.Error(), "the pipeline built") {
		t.Fatalf("got %v, want a digest mismatch", err)
	}
	if _, err := os.Stat(filepath.Join(prod, "app")); !os.IsNotExist(err) {
		t.Fatalf("prod was written: %v", err)
	}
}

func TestSmokeWaitsForReadinessThenChecks(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/healthz" && calls.Add(1) < 3 {
			http.Error(w, "warming up", http.StatusServiceUnavailable)
			return
		}
		_, _ = w.Write([]byte(`{"features":["c1","c2"]}`))
	}))
	defer srv.Close()
	checks := []Check{{Path: "/features", Contains: `"c2"`}}
	if err := Smoke(srv.Client(), srv.URL, time.Second, checks); err != nil {
		t.Fatal(err)
	}
	if calls.Load() < 3 {
		t.Fatalf("smoke did not wait: %d health calls", calls.Load())
	}
	err := Smoke(srv.Client(), srv.URL, time.Second, []Check{{Path: "/features", Contains: `"c9"`}})
	if err == nil {
		t.Fatal("smoke passed without c9")
	}
}

func TestWaitReadyGivesUp(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "down", http.StatusBadGateway)
	}))
	defer srv.Close()
	if err := WaitReady(srv.Client(), srv.URL, 60*time.Millisecond); err == nil {
		t.Fatal("ready on 502")
	}
}
