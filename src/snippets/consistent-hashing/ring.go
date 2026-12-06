// Package consistenthash holds the ring and jump hash from ring.ts, giving the same node for the
// same key:
//   - a Ring puts every node on a 32-bit ring at vnodes points and gives a key to the first point
//     clockwise from hash(key), so a new node takes only the keys just before its own points;
//   - JumpHash (Lamping and Veach, 2014) computes a bucket number with no table, for shards
//     numbered 0..n-1.
//
// Hash32 is FNV-1a followed by the murmur3 finalizer, over the bytes of the key. ring.ts hashes
// UTF-16 code units, which are the same values for ASCII keys.
package consistenthash

import (
	"fmt"
	"hash/fnv"
	"sort"
)

// Hash32 is FNV-1a with the murmur3 finalizer so close strings spread out.
func Hash32(text string) uint32 {
	f := fnv.New32a()
	f.Write([]byte(text))
	h := f.Sum32()
	h ^= h >> 16
	h *= 0x85ebca6b
	h ^= h >> 13
	h *= 0xc2b2ae35
	h ^= h >> 16
	return h
}

type point struct {
	position uint32
	node     string
}

// Ring maps keys to nodes. It is not safe for concurrent changes; build a new Ring and swap it in.
type Ring struct {
	vnodes int
	points []point
}

// NewRing places every node at vnodes points.
func NewRing(nodes []string, vnodes int) *Ring {
	r := &Ring{vnodes: vnodes}
	for _, node := range nodes {
		r.Add(node)
	}
	return r
}

// Add places node at its vnodes points.
func (r *Ring) Add(node string) {
	for i := 0; i < r.vnodes; i++ {
		r.points = append(r.points, point{Hash32(fmt.Sprintf("%s#%d", node, i)), node})
	}
	sort.Slice(r.points, func(a, b int) bool {
		if r.points[a].position != r.points[b].position {
			return r.points[a].position < r.points[b].position
		}
		return r.points[a].node < r.points[b].node
	})
}

// Remove takes node's points off the ring; its keys go to the next points clockwise.
func (r *Ring) Remove(node string) {
	kept := r.points[:0]
	for _, p := range r.points {
		if p.node != node {
			kept = append(kept, p)
		}
	}
	r.points = kept
}

// NodeFor returns the node of the first point at or after hash(key), wrapping past the top.
func (r *Ring) NodeFor(key string) string {
	h := Hash32(key)
	i := sort.Search(len(r.points), func(i int) bool { return r.points[i].position >= h })
	if i == len(r.points) {
		i = 0
	}
	return r.points[i].node
}

// Key64 makes a 64-bit key for JumpHash from two 32-bit hashes of the text.
func Key64(text string) uint64 {
	return uint64(Hash32(text))<<32 | uint64(Hash32("~"+text))
}

// JumpHash returns the bucket in [0, buckets) for key, as in the paper's code.
func JumpHash(key uint64, buckets int) int {
	b, j := int64(-1), int64(0)
	for j < int64(buckets) {
		b = j
		key = key*2862933555777941757 + 1
		j = int64(float64(b+1) * (float64(int64(1)<<31) / float64((key>>33)+1)))
	}
	return int(b)
}
