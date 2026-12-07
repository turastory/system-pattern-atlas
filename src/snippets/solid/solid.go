// Package solid shows three SOLID principles in Go. Small interfaces declared by the code that
// uses them (interface segregation), a contract every implementation runs (Liskov
// substitution), and a policy that owns the abstraction its details implement (dependency
// inversion). They are design heuristics, worth their cost when the change they prepare for
// happens.
package solid

import (
	"fmt"
	"time"
)

/* ---------- L: one contract, run against every implementation ---------- */

// Store keeps values by key. Contract: a value put is returned by Get until overwritten.
type Store interface {
	Put(key, value string)
	Get(key string) (string, bool)
}

type MapStore map[string]string

func (s MapStore) Put(k, v string) { s[k] = v }
func (s MapStore) Get(k string) (string, bool) {
	v, ok := s[k]
	return v, ok
}

// BoundedStore drops the oldest key past Cap. It has Store's methods, not its behaviour.
type BoundedStore struct {
	Cap   int
	m     map[string]string
	order []string
}

func (s *BoundedStore) Put(k, v string) {
	if s.m == nil {
		s.m = map[string]string{}
	}
	if _, ok := s.m[k]; !ok {
		s.order = append(s.order, k)
		if len(s.order) > s.Cap {
			delete(s.m, s.order[0])
			s.order = s.order[1:]
		}
	}
	s.m[k] = v
}

func (s *BoundedStore) Get(k string) (string, bool) {
	v, ok := s.m[k]
	return v, ok
}

// Contract returns the checks a fresh store fails.
func Contract(fresh func() Store) []string {
	var failed []string
	check := func(name string, ok bool) {
		if !ok {
			failed = append(failed, name)
		}
	}
	s := fresh()
	s.Put("a", "1")
	v, ok := s.Get("a")
	check("get returns what was put", ok && v == "1")
	s = fresh()
	s.Put("a", "1")
	s.Put("a", "2")
	v, ok = s.Get("a")
	check("put overwrites", ok && v == "2")
	_, ok = fresh().Get("missing")
	check("missing key is absent", !ok)
	s = fresh()
	keys := []string{"a", "b", "c", "d", "e"}
	for i, k := range keys {
		s.Put(k, fmt.Sprint(i))
	}
	all := true
	for i, k := range keys {
		v, ok := s.Get(k)
		all = all && ok && v == fmt.Sprint(i)
	}
	check("keeps every key put", all)
	return failed
}

/* ---------- I: each client takes only what it calls ---------- */

type Lister interface {
	List(prefix string) ([]string, error)
}

type Deleter interface {
	Delete(key string) error
}

// ListDeleter groups two small interfaces, the way io.ReadWriter groups io.Reader and io.Writer.
type ListDeleter interface {
	Lister
	Deleter
}

// Sweep needs List and Delete; its test fake implements those two methods and nothing else.
func Sweep(s ListDeleter, prefix string) (int, error) {
	keys, err := s.List(prefix)
	if err != nil {
		return 0, err
	}
	for _, k := range keys {
		if err := s.Delete(k); err != nil {
			return 0, err
		}
	}
	return len(keys), nil
}

/* ---------- D: the policy declares Notifier; an SMTP package implements it ---------- */

type Invoice struct {
	ID, Email string
	Due       time.Time
	Paid      bool
}

type Notifier interface {
	Notify(to, subject string) error
}

// SendReminders imports no mail package. `go list -deps` on it shows no net/smtp.
func SendReminders(n Notifier, now time.Time, invoices []Invoice) (int, error) {
	sent := 0
	for _, inv := range invoices {
		if inv.Paid || !now.After(inv.Due) {
			continue
		}
		if err := n.Notify(inv.Email, "Invoice "+inv.ID+" is overdue"); err != nil {
			return sent, err
		}
		sent++
	}
	return sent, nil
}
