// Package cacheeviction is an in-process cache with a fixed number of entries and two eviction
// policies: LRU drops the entry unused the longest, LFU the entry read the fewest times (ties go
// to the least recently used). Redis approximates both by sampling (maxmemory-samples); this
// cache keeps exact order, which is fine at the sizes an in-process cache holds.
package cacheeviction

import "container/list"

// Policy picks which entry goes when the cache is full.
type Policy int

const (
	LRU Policy = iota
	LFU
)

type entry struct {
	key   string
	value string
	count int
}

// Cache holds at most Capacity entries. It is not safe for concurrent use.
type Cache struct {
	capacity int
	policy   Policy
	order    *list.List // front is the most recently used
	items    map[string]*list.Element
	Evicted  int
}

// New returns an empty cache.
func New(capacity int, policy Policy) *Cache {
	return &Cache{capacity: capacity, policy: policy, order: list.New(), items: map[string]*list.Element{}}
}

// Get returns the value and true on a hit, and counts the read.
func (c *Cache) Get(key string) (string, bool) {
	el, ok := c.items[key]
	if !ok {
		return "", false
	}
	e := el.Value.(*entry)
	e.count++
	c.order.MoveToFront(el)
	return e.value, true
}

// Set stores the value, evicting one entry first when the cache is full.
func (c *Cache) Set(key, value string) {
	if el, ok := c.items[key]; ok {
		el.Value.(*entry).value = value
		c.order.MoveToFront(el)
		return
	}
	if len(c.items) >= c.capacity {
		c.evict()
	}
	c.items[key] = c.order.PushFront(&entry{key: key, value: value, count: 1})
}

func (c *Cache) evict() {
	victim := c.order.Back()
	if c.policy == LFU {
		// Walk from the least recently used end, so ties keep LRU order.
		for el := c.order.Back(); el != nil; el = el.Prev() {
			if el.Value.(*entry).count < victim.Value.(*entry).count {
				victim = el
			}
		}
	}
	c.order.Remove(victim)
	delete(c.items, victim.Value.(*entry).key)
	c.Evicted++
}

// Has reports whether the key is cached, without counting a read.
func (c *Cache) Has(key string) bool {
	_, ok := c.items[key]
	return ok
}
