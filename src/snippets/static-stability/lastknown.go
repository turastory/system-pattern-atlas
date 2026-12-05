// Package lastknown keeps a data plane running on its last known configuration.
//
// A data plane that asks the control plane for its configuration on every change stops working
// when the control plane does. Store keeps the last configuration it fetched successfully and
// serves it while fetches fail, so existing work goes on with possibly stale settings. A process
// that starts with no configuration yet uses the one saved on disk (independent startup) instead of
// refusing to start. https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/static-stability.html
package lastknown

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"sync"
	"time"
)

// Config is what the control plane hands to the data plane.
type Config struct {
	Version  int               `json:"version"`
	Backends []string          `json:"backends"`
	Settings map[string]string `json:"settings,omitempty"`
}

// Fetch asks the control plane for the current configuration.
type Fetch func(ctx context.Context) (Config, error)

// Store holds the last known configuration.
type Store struct {
	fetch Fetch
	path  string

	mu        sync.RWMutex
	current   Config
	isLoaded  bool
	fetchedAt time.Time
	lastErr   error
}

// ErrNoConfig means there is neither a fetched nor a saved configuration.
var ErrNoConfig = errors.New("lastknown: no configuration fetched or saved yet")

// New returns a Store that saves each fetched configuration to path.
func New(fetch Fetch, path string) *Store { return &Store{fetch: fetch, path: path} }

// Start loads the saved configuration, then tries one fetch. It fails only when neither works.
func (s *Store) Start(ctx context.Context) error {
	if data, err := os.ReadFile(s.path); err == nil {
		var saved Config
		if json.Unmarshal(data, &saved) == nil {
			s.mu.Lock()
			s.current, s.isLoaded = saved, true
			s.mu.Unlock()
		}
	}
	s.Refresh(ctx)
	if _, ok := s.Current(); !ok {
		return ErrNoConfig
	}
	return nil
}

// Refresh fetches once. On failure the current configuration stays as it is.
func (s *Store) Refresh(ctx context.Context) {
	cfg, err := s.fetch(ctx)
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastErr = err
	if err != nil {
		return
	}
	s.current, s.isLoaded, s.fetchedAt = cfg, true, time.Now()
	if data, err := json.Marshal(cfg); err == nil {
		_ = os.WriteFile(s.path, data, 0o600)
	}
}

// Current returns the last known configuration and whether there is one.
func (s *Store) Current() (Config, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.current, s.isLoaded
}

// Stale reports whether the last fetch failed, so the configuration in use may be out of date.
func (s *Store) Stale() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.lastErr != nil
}
