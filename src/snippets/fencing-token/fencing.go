// Package fencingtoken puts a fencing check in front of a resource that has none: an HTTP
// handler keeps the highest token per key and refuses a write that carries a lower one. The
// check and the write happen under one lock, so no other write fits between them.
//
// Clients send their token in the Fencing-Token header, e.g. the etcd revision of their lock
// key or a number from a database sequence.
package fencingtoken

import (
	"io"
	"net/http"
	"strconv"
	"sync"
)

// TokenHeader carries the writer's fencing token.
const TokenHeader = "Fencing-Token"

// Store keeps one body and the highest token that wrote it, per key.
type Store struct {
	mu    sync.Mutex
	rows  map[string]row
	write func(key string, body []byte) error
}

type row struct {
	body  []byte
	fence uint64
}

// NewStore wraps `write`, the resource's own write (a file, an external API), which knows
// nothing about tokens. It is called only for writes that pass the check.
func NewStore(write func(key string, body []byte) error) *Store {
	return &Store{rows: map[string]row{}, write: write}
}

// Put applies body under token, or reports false when a higher token has written key.
func (s *Store) Put(key string, token uint64, body []byte) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if current, ok := s.rows[key]; ok && token < current.fence {
		return false, nil
	}
	if err := s.write(key, body); err != nil {
		return false, err
	}
	s.rows[key] = row{body: body, fence: token}
	return true, nil
}

// Get returns the body and fence of key.
func (s *Store) Get(key string) ([]byte, uint64, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.rows[key]
	return r.body, r.fence, ok
}

// ServeHTTP handles PUT /<key> with the token header: 204 when applied, 409 when stale,
// 400 without a valid token.
func (s *Store) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPut {
		http.Error(w, "PUT only", http.StatusMethodNotAllowed)
		return
	}
	token, err := strconv.ParseUint(r.Header.Get(TokenHeader), 10, 64)
	if err != nil {
		http.Error(w, "missing or invalid "+TokenHeader, http.StatusBadRequest)
		return
	}
	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	applied, err := s.Put(r.URL.Path, token, body)
	switch {
	case err != nil:
		http.Error(w, err.Error(), http.StatusBadGateway)
	case !applied:
		http.Error(w, "stale fencing token", http.StatusConflict)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
