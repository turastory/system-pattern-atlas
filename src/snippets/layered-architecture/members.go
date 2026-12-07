// Package layeredarchitecture is a member API in three layers: presentation (net/http),
// business (rules and use cases) and data access (storage). Each layer calls only the one
// under it. In a real module each layer is its own package, so `go list -deps` and depguard
// can check the direction.
package layeredarchitecture

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

/* ---------- Data access ---------- */

type Member struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Points int    `json:"points"`
}

type Repository struct {
	mu   sync.Mutex
	rows map[int]Member
	next int
}

func NewRepository() *Repository { return &Repository{rows: map[int]Member{}} }

func (r *Repository) Find(id int) (Member, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	m, ok := r.rows[id]
	return m, ok
}

func (r *Repository) Insert(name string) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.next++
	r.rows[r.next] = Member{ID: r.next, Name: name}
	return r.next
}

func (r *Repository) Update(m Member) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.rows[m.ID] = m
}

/* ---------- Business ---------- */

// GradeOf is the one copy of the grading rule.
func GradeOf(points int) string {
	switch {
	case points >= 1000:
		return "gold"
	case points >= 300:
		return "silver"
	}
	return "bronze"
}

type Service struct{ repo *Repository }

func NewService(repo *Repository) *Service { return &Service{repo: repo} }

func (s *Service) Create(name string) (int, bool) {
	name = strings.TrimSpace(name)
	if name == "" {
		return 0, false
	}
	return s.repo.Insert(name), true
}

func (s *Service) AddPoints(id, points int) bool {
	m, ok := s.repo.Find(id)
	if !ok || points <= 0 {
		return false
	}
	m.Points += points
	s.repo.Update(m)
	return true
}

type MemberView struct {
	Member
	Grade string `json:"grade"`
}

func (s *Service) Get(id int) (MemberView, bool) {
	m, ok := s.repo.Find(id)
	return MemberView{Member: m, Grade: GradeOf(m.Points)}, ok
}

/* ---------- Presentation ---------- */

// Handler serves POST /members, POST /members/{id}/points and GET /members/{id}.
func Handler(svc *Service) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /members", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Name string }
		_ = json.NewDecoder(r.Body).Decode(&in)
		id, ok := svc.Create(in.Name)
		if !ok {
			http.Error(w, "invalid", http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]int{"id": id})
	})
	mux.HandleFunc("POST /members/{id}/points", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.Atoi(r.PathValue("id"))
		var in struct{ Points int }
		_ = json.NewDecoder(r.Body).Decode(&in)
		if !svc.AddPoints(id, in.Points) {
			http.Error(w, "invalid", http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("GET /members/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, _ := strconv.Atoi(r.PathValue("id"))
		view, ok := svc.Get(id)
		if !ok {
			http.NotFound(w, r)
			return
		}
		_ = json.NewEncoder(w).Encode(view)
	})
	return mux
}
