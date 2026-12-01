// Package pool is a fixed-size connection pool with HikariCP's waiting and leak rules:
//   - The pool holds MaximumPoolSize connections. Get takes an idle one at once; with none idle
//     it waits, and a connection given back goes to the goroutine that has waited longest.
//     HikariCP hands connections to waiting threads through a fair (first in, first out) queue,
//     though a thread that has just asked can take an idle one first; this example is strictly
//     first in, first out.
//   - A Get still waiting after ConnectionTimeout returns ErrTimeout instead of waiting on.
//   - A connection out of the pool for LeakDetectionThreshold is reported once through OnLeak
//     (0 turns this off). The report changes nothing: the connection stays out until Put.
//
// Go's database/sql has its own pool (SetMaxOpenConns); its Conn and QueryContext wait for a
// free connection until the context ends, so pass a context with a deadline there.
package pool

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"
)

type Config struct {
	PoolName               string
	MaximumPoolSize        int           // maximumPoolSize
	ConnectionTimeout      time.Duration // connectionTimeout
	LeakDetectionThreshold time.Duration // leakDetectionThreshold; 0 is off
}

// ErrTimeout is returned when no connection became free within ConnectionTimeout.
var ErrTimeout = errors.New("connection is not available")

// Conn is a borrowed connection. Give it back with Pool.Put.
type Conn struct {
	ID        int
	leakTimer *time.Timer
}

type Pool struct {
	cfg    Config
	OnLeak func(c *Conn, heldFor time.Duration)

	mu      sync.Mutex
	idle    []*Conn
	active  int
	waiters []chan *Conn // longest waiter first
}

func New(cfg Config) *Pool {
	p := &Pool{cfg: cfg}
	for i := 0; i < cfg.MaximumPoolSize; i++ {
		p.idle = append(p.idle, &Conn{ID: i})
	}
	return p
}

// Get borrows a connection, waiting up to ConnectionTimeout (or until ctx ends).
func (p *Pool) Get(ctx context.Context) (*Conn, error) {
	start := time.Now()
	p.mu.Lock()
	if n := len(p.idle); n > 0 {
		c := p.idle[0]
		p.idle = p.idle[1:]
		p.lend(c)
		p.mu.Unlock()
		return c, nil
	}
	ch := make(chan *Conn, 1)
	p.waiters = append(p.waiters, ch)
	p.mu.Unlock()

	timer := time.NewTimer(p.cfg.ConnectionTimeout)
	defer timer.Stop()
	select {
	case c := <-ch:
		return c, nil
	case <-timer.C:
	case <-ctx.Done():
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if !p.removeWaiter(ch) {
		// Put handed us a connection while we were giving up; keep it.
		return <-ch, nil
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return nil, fmt.Errorf("%s - %w, request timed out after %dms (total=%d, active=%d, idle=%d, waiting=%d)",
		p.cfg.PoolName, ErrTimeout, time.Since(start).Milliseconds(),
		p.cfg.MaximumPoolSize, p.active, len(p.idle), len(p.waiters))
}

// Put gives a connection back; the longest waiter gets it.
func (p *Pool) Put(c *Conn) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if c.leakTimer != nil {
		c.leakTimer.Stop()
		c.leakTimer = nil
	}
	p.active--
	if len(p.waiters) > 0 {
		ch := p.waiters[0]
		p.waiters = p.waiters[1:]
		p.lend(c)
		ch <- c
		return
	}
	p.idle = append(p.idle, c)
}

// Stats returns active connections and waiting goroutines.
func (p *Pool) Stats() (active, waiting int) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.active, len(p.waiters)
}

func (p *Pool) lend(c *Conn) {
	p.active++
	if p.cfg.LeakDetectionThreshold > 0 && p.OnLeak != nil {
		threshold, onLeak := p.cfg.LeakDetectionThreshold, p.OnLeak
		c.leakTimer = time.AfterFunc(threshold, func() { onLeak(c, threshold) })
	}
}

func (p *Pool) removeWaiter(ch chan *Conn) bool {
	for i, w := range p.waiters {
		if w == ch {
			p.waiters = append(p.waiters[:i], p.waiters[i+1:]...)
			return true
		}
	}
	return false
}
