// Package optimisticlocking exposes a versioned resource over HTTP with ETag and If-Match:
// GET returns the version as a strong ETag, and PUT succeeds only if If-Match still names the
// current version. A stale If-Match gets 412 Precondition Failed; a PUT without If-Match gets
// 428 Precondition Required (RFC 6585), so no client can overwrite blindly. If-Match: * is
// refused with 428 too, because it matches any version.
package optimisticlocking

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

// ErrVersionMismatch means the stored version is no longer the one the caller expected.
var ErrVersionMismatch = errors.New("optimisticlocking: version mismatch")

// Store keeps one document per id with a version that goes up on every write. A SQL store
// would implement CompareAndSwap as
// UPDATE documents SET body = $2, version = version + 1 WHERE id = $1 AND version = $3
// and return ErrVersionMismatch when it changed 0 rows.
type Store interface {
	Get(id string) (body []byte, version int64, ok bool)
	CompareAndSwap(id string, expected int64, body []byte) (newVersion int64, err error)
}

// MemStore is an in-memory Store.
type MemStore struct {
	mu   sync.Mutex
	docs map[string]doc
}

type doc struct {
	body    []byte
	version int64
}

func NewMemStore() *MemStore { return &MemStore{docs: map[string]doc{}} }

// Put creates or replaces a document unconditionally (for setup) and returns its version.
func (s *MemStore) Put(id string, body []byte) int64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	d := doc{body: body, version: s.docs[id].version + 1}
	s.docs[id] = d
	return d.version
}

func (s *MemStore) Get(id string) ([]byte, int64, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	d, ok := s.docs[id]
	return d.body, d.version, ok
}

func (s *MemStore) CompareAndSwap(id string, expected int64, body []byte) (int64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	d, ok := s.docs[id]
	if !ok || d.version != expected {
		return 0, ErrVersionMismatch
	}
	d = doc{body: body, version: d.version + 1}
	s.docs[id] = d
	return d.version, nil
}

// etag renders a version as a strong entity tag, e.g. "v3".
func etag(version int64) string { return fmt.Sprintf(`"v%d"`, version) }

// parseIfMatch accepts a single strong tag made by etag. Weak tags (W/"...") never match:
// If-Match uses the strong comparison.
func parseIfMatch(value string) (int64, bool) {
	value = strings.TrimSpace(value)
	if !strings.HasPrefix(value, `"v`) || !strings.HasSuffix(value, `"`) {
		return 0, false
	}
	version, err := strconv.ParseInt(value[2:len(value)-1], 10, 64)
	return version, err == nil
}

// Handler serves GET and PUT on /documents/{id}.
func Handler(store Store) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /documents/{id}", func(w http.ResponseWriter, r *http.Request) {
		body, version, ok := store.Get(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("ETag", etag(version))
		w.Write(body)
	})
	mux.HandleFunc("PUT /documents/{id}", func(w http.ResponseWriter, r *http.Request) {
		ifMatch := strings.TrimSpace(r.Header.Get("If-Match"))
		// "If-Match: *" is true for any existing version, so it would not stop a lost update.
		// This API asks for a specific ETag instead.
		if ifMatch == "" || ifMatch == "*" {
			http.Error(w, `send If-Match with the ETag from GET`, http.StatusPreconditionRequired)
			return
		}
		expected, ok := parseIfMatch(ifMatch)
		if !ok {
			http.Error(w, "If-Match does not name a current version", http.StatusPreconditionFailed)
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		version, err := store.CompareAndSwap(r.PathValue("id"), expected, body)
		if errors.Is(err, ErrVersionMismatch) {
			// The client must GET again, reapply its change and PUT with the new ETag.
			if _, current, found := store.Get(r.PathValue("id")); found {
				w.Header().Set("ETag", etag(current))
			}
			http.Error(w, "the document changed since you read it", http.StatusPreconditionFailed)
			return
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("ETag", etag(version))
		w.WriteHeader(http.StatusNoContent)
	})
	return mux
}
