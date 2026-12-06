package cacheeviction

import (
	"fmt"
	"testing"
)

// warm reads hot keys h0..h9 ten times each through a cache-aside read.
func warm(c *Cache) {
	for round := 0; round < 10; round++ {
		for i := 0; i < 10; i++ {
			key := fmt.Sprintf("h%d", i)
			if _, ok := c.Get(key); !ok {
				c.Set(key, "v")
			}
		}
	}
}

// scan reads n other keys once each.
func scan(c *Cache, n int) {
	for i := 0; i < n; i++ {
		key := fmt.Sprintf("s%d", i)
		if _, ok := c.Get(key); !ok {
			c.Set(key, "v")
		}
	}
}

func hotLeft(c *Cache) int {
	left := 0
	for i := 0; i < 10; i++ {
		if c.Has(fmt.Sprintf("h%d", i)) {
			left++
		}
	}
	return left
}

func TestScanPushesHotKeysOutOfLRU(t *testing.T) {
	c := New(20, LRU)
	warm(c)
	scan(c, 40)
	if got := hotLeft(c); got != 0 {
		t.Fatalf("hot keys left under LRU = %d, want 0", got)
	}
}

func TestScanLeavesHotKeysInLFU(t *testing.T) {
	c := New(20, LFU)
	warm(c)
	scan(c, 40)
	if got := hotLeft(c); got != 10 {
		t.Fatalf("hot keys left under LFU = %d, want 10", got)
	}
	if c.Evicted != 30 {
		t.Fatalf("evicted = %d, want 30", c.Evicted)
	}
}

func TestLRUDropsTheLeastRecentlyUsed(t *testing.T) {
	c := New(2, LRU)
	c.Set("a", "1")
	c.Set("b", "2")
	c.Get("a")
	c.Set("c", "3")
	if c.Has("b") || !c.Has("a") || !c.Has("c") {
		t.Fatal("LRU should have evicted b")
	}
}
