// Package proxy has three stand-ins for a Reports store. Each implements the same Reports
// interface as the real store, holds (or will create) the real one, and decides when and
// whether a call reaches it: Lazy creates it on first use, Caching answers repeated reads from
// memory, Guard checks the caller's role.
package proxy

import (
	"container/list"
	"errors"
	"fmt"
	"io"
	"sync"
)

// User is the caller. Role is "viewer", "ops" or "admin".
type User struct {
	Name string
	Role string
}

// Reports is the subject: the real store and every proxy implement it.
type Reports interface {
	// Get returns the rendered report.
	Get(u User, id int) ([]byte, error)
	// Delete removes one report.
	Delete(u User, id int) error
	// Purge removes every report from before the given day and returns how many it removed.
	Purge(u User, beforeDay int) (int, error)
}

// Lazy is a virtual proxy: it creates the real store on the first call, once, even when the
// first calls arrive concurrently.
type Lazy struct {
	real func() Reports
}

func NewLazy(newReal func() Reports) *Lazy { return &Lazy{real: sync.OnceValue(newReal)} }

func (l *Lazy) Get(u User, id int) ([]byte, error)       { return l.real().Get(u, id) }
func (l *Lazy) Delete(u User, id int) error              { return l.real().Delete(u, id) }
func (l *Lazy) Purge(u User, beforeDay int) (int, error) { return l.real().Purge(u, beforeDay) }

// Caching is a caching proxy: it keeps up to capacity rendered reports, evicting the least
// recently used, and drops entries that a Delete or Purge may have made stale.
type Caching struct {
	next     Reports
	capacity int

	mu     sync.Mutex
	order  *list.List // front: most recently used; values are ids
	byID   map[int]*list.Element
	bodies map[int][]byte
	hits   int
	misses int
}

func NewCaching(next Reports, capacity int) *Caching {
	return &Caching{next: next, capacity: capacity, order: list.New(),
		byID: map[int]*list.Element{}, bodies: map[int][]byte{}}
}

func (c *Caching) Get(u User, id int) ([]byte, error) {
	c.mu.Lock()
	if el, ok := c.byID[id]; ok {
		c.order.MoveToFront(el)
		c.hits++
		body := c.bodies[id]
		c.mu.Unlock()
		return body, nil
	}
	c.misses++
	c.mu.Unlock()

	body, err := c.next.Get(u, id)
	if err != nil || c.capacity <= 0 {
		return body, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, ok := c.byID[id]; !ok {
		c.byID[id] = c.order.PushFront(id)
		c.bodies[id] = body
		if c.order.Len() > c.capacity {
			oldest := c.order.Back()
			c.order.Remove(oldest)
			delete(c.byID, oldest.Value.(int))
			delete(c.bodies, oldest.Value.(int))
		}
	}
	return body, nil
}

func (c *Caching) Delete(u User, id int) error {
	err := c.next.Delete(u, id)
	c.mu.Lock()
	if el, ok := c.byID[id]; ok {
		c.order.Remove(el)
		delete(c.byID, id)
		delete(c.bodies, id)
	}
	c.mu.Unlock()
	return err
}

// Purge can't tell which ids the store removed, so it empties the cache.
func (c *Caching) Purge(u User, beforeDay int) (int, error) {
	n, err := c.next.Purge(u, beforeDay)
	c.mu.Lock()
	c.order.Init()
	c.byID = map[int]*list.Element{}
	c.bodies = map[int][]byte{}
	c.mu.Unlock()
	return n, err
}

// Stats returns the hits and misses so far.
func (c *Caching) Stats() (hits, misses int) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.hits, c.misses
}

// ErrForbidden is returned when the caller's role may not make the call.
var ErrForbidden = errors.New("forbidden")

// Guard is a protection proxy: Delete needs the admin role and Purge admin or ops. Every call it
// lets through is written to the audit log. It sees only the calls made on it: if the real
// store's Purge calls the store's own Delete, those deletes never pass through Guard.
type Guard struct {
	next  Reports
	audit io.Writer
}

func NewGuard(next Reports, audit io.Writer) *Guard { return &Guard{next: next, audit: audit} }

func (g *Guard) Get(u User, id int) ([]byte, error) { return g.next.Get(u, id) }

func (g *Guard) Delete(u User, id int) error {
	if u.Role != "admin" {
		return fmt.Errorf("delete %d by %s: %w", id, u.Name, ErrForbidden)
	}
	fmt.Fprintf(g.audit, "delete id=%d by=%s\n", id, u.Name)
	return g.next.Delete(u, id)
}

func (g *Guard) Purge(u User, beforeDay int) (int, error) {
	if u.Role != "admin" && u.Role != "ops" {
		return 0, fmt.Errorf("purge by %s: %w", u.Name, ErrForbidden)
	}
	fmt.Fprintf(g.audit, "purge before=%d by=%s\n", beforeDay, u.Name)
	return g.next.Purge(u, beforeDay)
}
