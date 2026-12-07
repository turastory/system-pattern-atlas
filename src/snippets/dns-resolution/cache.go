// Package dnsresolution shows two things a Go service decides about name lookups.
//
// Go's pure Go resolver keeps no DNS answers between calls: the net package source has no
// lookup cache, and in the entry's recorded run a client built with CGO_ENABLED=0 that looked
// a name up every 250 ms sent every lookup to the resolver. The cgo resolver calls the
// system's getaddrinfo instead, where a host cache such as nscd may answer. Cache adds a
// client-side cache with a fixed lifetime for answers and a shorter one for failures, the way
// the JVM's networkaddress.cache.ttl and networkaddress.cache.negative.ttl do. Keep the
// lifetime at or below the record's TTL, or the client keeps an address after the record
// changes.
//
// Candidates lists the names a resolv.conf stub tries for one lookup (resolv.conf(5): a name
// with fewer dots than ndots goes through the search list first). With Kubernetes' default
// ndots:5, a name ending in a dot skips the search list.
package dnsresolution

import (
	"context"
	"strings"
	"sync"
	"time"
)

// LookupFunc is net.DefaultResolver.LookupHost or a stand-in for tests.
type LookupFunc func(ctx context.Context, host string) ([]string, error)

// Cache keeps successful lookups for TTL and failed ones for NegativeTTL.
type Cache struct {
	Lookup      LookupFunc
	TTL         time.Duration
	NegativeTTL time.Duration
	Now         func() time.Time

	mu      sync.Mutex
	entries map[string]entry
}

type entry struct {
	addrs   []string
	err     error
	expires time.Time
}

// LookupHost answers from the cache while the entry is fresh and asks Lookup otherwise.
func (c *Cache) LookupHost(ctx context.Context, host string) ([]string, error) {
	now := c.now()
	c.mu.Lock()
	if e, ok := c.entries[host]; ok && now.Before(e.expires) {
		c.mu.Unlock()
		return e.addrs, e.err
	}
	c.mu.Unlock()

	addrs, err := c.Lookup(ctx, host)
	life := c.TTL
	if err != nil {
		life = c.NegativeTTL
	}
	if life > 0 {
		c.mu.Lock()
		if c.entries == nil {
			c.entries = map[string]entry{}
		}
		c.entries[host] = entry{addrs: addrs, err: err, expires: now.Add(life)}
		c.mu.Unlock()
	}
	return addrs, err
}

func (c *Cache) now() time.Time {
	if c.Now != nil {
		return c.Now()
	}
	return time.Now()
}

// Candidates returns the fully qualified names a stub resolver tries for name, in order.
func Candidates(name string, search []string, ndots int) []string {
	if strings.HasSuffix(name, ".") {
		return []string{name}
	}
	withSearch := make([]string, 0, len(search)+1)
	for _, domain := range search {
		withSearch = append(withSearch, name+"."+strings.TrimSuffix(domain, ".")+".")
	}
	if strings.Count(name, ".") >= ndots {
		return append([]string{name + "."}, withSearch...)
	}
	return append(withSearch, name+".")
}
