// Package outlier is a client-side round-robin balancer that ejects failing hosts with the
// consecutive-error rule of Envoy's outlier detection.
//
//   - Report counts each result per host. Consecutive5xx failures in a row eject the host.
//   - An ejected host stays out for BaseEjection times the number of times it was ejected,
//     capped at MaxEjection. Pick lets it back in once that time has passed. Unlike Envoy, this
//     example never lowers the count for a host that has stayed in.
//   - Ejection happens only while (ejected + 1) / hosts stays at or below MaxEjectionPercent, so
//     a failure shared by every host cannot empty the pool. Envoy's default of 10 ejects nobody
//     in a pool of fewer than 10 hosts.
//
// https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/upstream/outlier
package outlier

import (
	"errors"
	"sync"
	"time"
)

// Options mirror Envoy's outlier_detection fields of the same names.
type Options struct {
	Consecutive5xx     int           // consecutive_5xx; 0 means 5
	BaseEjection       time.Duration // base_ejection_time; 0 means 30 s
	MaxEjection        time.Duration // max_ejection_time; 0 means 300 s
	MaxEjectionPercent int           // max_ejection_percent; 0 means 10
}

type host struct {
	addr        string
	consecutive int
	ejections   int
	until       time.Time // ejected while now is before until
}

// Balancer picks hosts in turn, skipping ejected ones.
type Balancer struct {
	mu    sync.Mutex
	opts  Options
	hosts []*host
	next  int
}

// ErrNoHost is returned when every host is ejected.
var ErrNoHost = errors.New("outlier: no host available")

// New returns a balancer over addrs with Envoy's defaults filled in.
func New(addrs []string, opts Options) *Balancer {
	if opts.Consecutive5xx == 0 {
		opts.Consecutive5xx = 5
	}
	if opts.BaseEjection == 0 {
		opts.BaseEjection = 30 * time.Second
	}
	if opts.MaxEjection == 0 {
		opts.MaxEjection = 300 * time.Second
	}
	if opts.MaxEjectionPercent == 0 {
		opts.MaxEjectionPercent = 10
	}
	b := &Balancer{opts: opts}
	for _, addr := range addrs {
		b.hosts = append(b.hosts, &host{addr: addr})
	}
	return b
}

// Pick returns the next host that is not ejected at now.
func (b *Balancer) Pick(now time.Time) (string, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	for range b.hosts {
		h := b.hosts[b.next%len(b.hosts)]
		b.next++
		if !now.Before(h.until) {
			return h.addr, nil
		}
	}
	return "", ErrNoHost
}

// Report records the result of one request to addr. A failure is a 5xx, a timeout or a
// connection error.
func (b *Balancer) Report(addr string, failed bool, now time.Time) {
	b.mu.Lock()
	defer b.mu.Unlock()
	h := b.find(addr)
	if h == nil {
		return
	}
	if !failed {
		h.consecutive = 0
		return
	}
	h.consecutive++
	if h.consecutive < b.opts.Consecutive5xx || now.Before(h.until) {
		return
	}
	h.consecutive = 0
	if 100*(b.ejectedAt(now)+1) > b.opts.MaxEjectionPercent*len(b.hosts) {
		return
	}
	h.ejections++
	out := time.Duration(h.ejections) * b.opts.BaseEjection
	if out > b.opts.MaxEjection {
		out = b.opts.MaxEjection
	}
	h.until = now.Add(out)
}

// Ejected reports whether addr is out at now.
func (b *Balancer) Ejected(addr string, now time.Time) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	h := b.find(addr)
	return h != nil && now.Before(h.until)
}

func (b *Balancer) ejectedAt(now time.Time) int {
	n := 0
	for _, h := range b.hosts {
		if now.Before(h.until) {
			n++
		}
	}
	return n
}

func (b *Balancer) find(addr string) *host {
	for _, h := range b.hosts {
		if h.addr == addr {
			return h
		}
	}
	return nil
}
