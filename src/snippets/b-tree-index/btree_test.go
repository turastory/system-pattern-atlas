package btree

import (
	"fmt"
	"testing"
)

// shuffled returns 1..n in a fixed scrambled order.
func shuffled(n int) []int64 {
	keys := make([]int64, n)
	for i := range keys {
		keys[i] = int64(i + 1)
	}
	for i := n - 1; i > 0; i-- {
		j := (i*7919 + 13) % (i + 1)
		keys[i], keys[j] = keys[j], keys[i]
	}
	return keys
}

func TestSortedLeavesAndHeight(t *testing.T) {
	tree := New(4, 90)
	for _, k := range shuffled(300) {
		tree.Insert(Key{k}, "")
	}
	pages, keys := tree.Leaves()
	if keys != 300 {
		t.Fatalf("keys = %d", keys)
	}
	entries, read := tree.Prefix(Key{150})
	if len(entries) != 1 || entries[0].Key[0] != 150 {
		t.Fatalf("lookup 150: %v", entries)
	}
	if len(read) != tree.Height() {
		t.Errorf("lookup read %d pages, height %d (leaves %d)", len(read), tree.Height(), pages)
	}
}

func TestFillfactorOnSequentialInserts(t *testing.T) {
	seq, rnd := New(10, 90), New(10, 90)
	for i := int64(1); i <= 1000; i++ {
		seq.Insert(Key{i}, "")
	}
	for _, k := range shuffled(1000) {
		rnd.Insert(Key{k}, "")
	}
	seqPages, _ := seq.Leaves()
	rndPages, _ := rnd.Leaves()
	if fill := 1000.0 / float64(seqPages*10); fill < 0.85 {
		t.Errorf("sequential fill = %.2f, want >= 0.85", fill)
	}
	if rndPages <= seqPages {
		t.Errorf("random inserts used %d leaves, sequential %d", rndPages, seqPages)
	}
}

func TestLeftmostPrefix(t *testing.T) {
	tree := New(4, 90)
	for _, i := range shuffled(200) {
		customer, day := (i-1)/10+1, (i-1)%10+1
		tree.Insert(Key{customer, day}, fmt.Sprintf("%d:%d", customer, day))
	}
	entries, read := tree.Prefix(Key{7})
	if len(entries) != 10 || entries[0].Value != "7:1" || entries[9].Value != "7:10" {
		t.Fatalf("customer 7: %v", entries)
	}
	pages, _ := tree.Leaves()
	if len(read) >= pages/4 {
		t.Errorf("prefix read %d pages of %d leaves", len(read), pages)
	}
}
