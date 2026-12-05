package lastknown

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
)

type controlPlane struct {
	cfg  Config
	down bool
}

func (c *controlPlane) fetch(context.Context) (Config, error) {
	if c.down {
		return Config{}, errors.New("control plane unavailable")
	}
	return c.cfg, nil
}

func TestKeepsServingTheLastConfigWhenTheControlPlaneStops(t *testing.T) {
	cp := &controlPlane{cfg: Config{Version: 1, Backends: []string{"a", "b", "c"}}}
	s := New(cp.fetch, filepath.Join(t.TempDir(), "config.json"))
	if err := s.Start(context.Background()); err != nil {
		t.Fatal(err)
	}
	cp.down = true
	s.Refresh(context.Background())
	got, ok := s.Current()
	if !ok || got.Version != 1 || len(got.Backends) != 3 {
		t.Fatalf("Current = %+v %v, want version 1 with 3 backends", got, ok)
	}
	if !s.Stale() {
		t.Fatal("a failed fetch should mark the configuration stale")
	}
}

func TestStartsFromTheSavedConfigWhileTheControlPlaneIsDown(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.json")
	cp := &controlPlane{cfg: Config{Version: 7, Backends: []string{"a"}}}
	if err := New(cp.fetch, path).Start(context.Background()); err != nil {
		t.Fatal(err)
	}
	cp.down = true
	restarted := New(cp.fetch, path)
	if err := restarted.Start(context.Background()); err != nil {
		t.Fatalf("restart with the control plane down: %v", err)
	}
	if got, _ := restarted.Current(); got.Version != 7 {
		t.Fatalf("version = %d, want 7", got.Version)
	}
}

func TestFailsToStartWithNothingFetchedOrSaved(t *testing.T) {
	cp := &controlPlane{down: true}
	err := New(cp.fetch, filepath.Join(t.TempDir(), "config.json")).Start(context.Background())
	if !errors.Is(err, ErrNoConfig) {
		t.Fatalf("err = %v, want ErrNoConfig", err)
	}
}

func TestPicksUpNewConfigOnceTheControlPlaneIsBack(t *testing.T) {
	cp := &controlPlane{cfg: Config{Version: 1}}
	s := New(cp.fetch, filepath.Join(t.TempDir(), "config.json"))
	_ = s.Start(context.Background())
	cp.down = true
	s.Refresh(context.Background())
	cp.down, cp.cfg = false, Config{Version: 2}
	s.Refresh(context.Background())
	if got, _ := s.Current(); got.Version != 2 || s.Stale() {
		t.Fatalf("Current = %+v stale=%v, want version 2 fresh", got, s.Stale())
	}
}
