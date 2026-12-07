// Package observer has a Subject that notifies subscribers without knowing who they are.
// Subscribe returns the function that removes the subscriber again. Notify calls subscribers
// in subscription order on the caller's goroutine; a subscriber that panics is recovered and
// reported, and the rest are still notified.
package observer

import (
	"fmt"
	"sync"
)

type Subject[T any] struct {
	mu   sync.Mutex
	next int
	subs []sub[T]
}

type sub[T any] struct {
	id int
	fn func(T)
}

// Subscribe adds fn and returns the function that removes it. Calling it twice is harmless.
func (s *Subject[T]) Subscribe(fn func(T)) (unsubscribe func()) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.next++
	id := s.next
	s.subs = append(s.subs, sub[T]{id: id, fn: fn})
	return func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		for i, x := range s.subs {
			if x.id == id {
				s.subs = append(s.subs[:i:i], s.subs[i+1:]...)
				return
			}
		}
	}
}

// Len is the number of current subscribers. A count that only grows means someone forgot to
// unsubscribe.
func (s *Subject[T]) Len() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.subs)
}

// Notify calls every subscriber with event and returns how many returned normally and the
// panics it recovered, one error each.
func (s *Subject[T]) Notify(event T) (delivered int, errs []error) {
	s.mu.Lock()
	subs := append([]sub[T](nil), s.subs...) // a subscriber may unsubscribe while we notify
	s.mu.Unlock()
	for _, x := range subs {
		if err := call(x.fn, event); err != nil {
			errs = append(errs, err)
			continue
		}
		delivered++
	}
	return delivered, errs
}

func call[T any](fn func(T), event T) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("subscriber panicked: %v", r)
		}
	}()
	fn(event)
	return nil
}
