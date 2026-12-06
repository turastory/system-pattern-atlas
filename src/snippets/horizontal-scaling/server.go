// Package horizontalscaling is an HTTP service that can run as many identical instances behind a
// load balancer. Any instance can answer any request only if nothing a later request needs stays
// in one instance's memory: sessions go through a SessionStore, and MemoryStore is the one that
// breaks once a round-robin balancer sends the next request elsewhere.
//
// The recorded horizontal-scaling runs on this page ran this handler in every app container.
package horizontalscaling

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"sync"
)

// SessionStore keeps who is logged in. Keep it outside the instance (a database, Redis) when
// more than one instance serves the same users.
type SessionStore interface {
	Get(ctx context.Context, id string) (user string, ok bool, err error)
	Put(ctx context.Context, id, user string) error
}

// MemoryStore keeps sessions in this instance's memory: fine for one instance, lost on every
// other instance and on restart.
type MemoryStore struct {
	mu       sync.Mutex
	sessions map[string]string
}

func NewMemoryStore() *MemoryStore { return &MemoryStore{sessions: map[string]string{}} }

func (m *MemoryStore) Get(_ context.Context, id string) (string, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	user, ok := m.sessions[id]
	return user, ok, nil
}

func (m *MemoryStore) Put(_ context.Context, id, user string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sessions[id] = user
	return nil
}

// Burn does a fixed amount of CPU work: rounds of SHA-256 over the previous digest.
func Burn(rounds int) [32]byte {
	var sum [32]byte
	for i := 0; i < rounds; i++ {
		sum = sha256.Sum256(sum[:])
	}
	return sum
}

// Server is one instance. Instance names it in the X-Instance response header so a client can
// see which instance answered.
type Server struct {
	Instance string
	Sessions SessionStore
	// Rounds of Burn per /work request: the part every instance can do on its own.
	Rounds int
	// Shared, when set, runs once per /work request on a dependency every instance shares, such
	// as one PostgreSQL. Adding instances does not add capacity to it.
	Shared func(ctx context.Context) error
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /work", s.work)
	mux.HandleFunc("POST /login", s.login)
	mux.HandleFunc("GET /me", s.me)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	return s.tag(mux)
}

func (s *Server) tag(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Instance", s.Instance)
		next.ServeHTTP(w, r)
	})
}

func (s *Server) work(w http.ResponseWriter, r *http.Request) {
	sum := Burn(s.Rounds)
	if s.Shared != nil {
		if err := s.Shared(r.Context()); err != nil {
			http.Error(w, err.Error(), http.StatusServiceUnavailable)
			return
		}
	}
	_, _ = w.Write([]byte(hex.EncodeToString(sum[:4])))
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	user := r.URL.Query().Get("user")
	if user == "" {
		http.Error(w, "user required", http.StatusBadRequest)
		return
	}
	var raw [16]byte
	_, _ = rand.Read(raw[:])
	id := hex.EncodeToString(raw[:])
	if err := s.Sessions.Put(r.Context(), id, user); err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "sid", Value: id, Path: "/", HttpOnly: true})
	_, _ = w.Write([]byte(user))
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("sid")
	if err != nil {
		http.Error(w, "no session", http.StatusUnauthorized)
		return
	}
	user, ok, err := s.Sessions.Get(r.Context(), cookie.Value)
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	if !ok {
		http.Error(w, "unknown session", http.StatusUnauthorized)
		return
	}
	_, _ = w.Write([]byte(user))
}
