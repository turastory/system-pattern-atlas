package consistenthash

import (
	"fmt"
	"testing"
)

// Values computed by ring.ts for the same keys, so the two snippets agree.
func TestMatchesTheTypeScriptSnippet(t *testing.T) {
	r := NewRing([]string{"node-0", "node-1", "node-2", "node-3"}, 100)
	cases := []struct {
		key   string
		hash  uint32
		node  string
		key64 uint64
		jump5 int
	}{
		{"key-0", 4105692849, "node-1", 17633816513877431544, 2},
		{"key-2", 518718929, "node-3", 2227880836268101451, 4},
		{"key-5", 2439068142, "node-0", 10475717905501958117, 3},
	}
	for _, c := range cases {
		if got := Hash32(c.key); got != c.hash {
			t.Errorf("Hash32(%q) = %d, want %d", c.key, got, c.hash)
		}
		if got := r.NodeFor(c.key); got != c.node {
			t.Errorf("NodeFor(%q) = %s, want %s", c.key, got, c.node)
		}
		if got := Key64(c.key); got != c.key64 {
			t.Errorf("Key64(%q) = %d, want %d", c.key, got, c.key64)
		}
		if got := JumpHash(c.key64, 5); got != c.jump5 {
			t.Errorf("JumpHash(%q, 5) = %d, want %d", c.key, got, c.jump5)
		}
	}
	if JumpHash(1, 10) != 6 || JumpHash(0xdeadbeef, 1000) != 285 || JumpHash(256, 1024) != 520 {
		t.Error("JumpHash differs from ring.ts")
	}
}

func keys(n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = fmt.Sprintf("key-%d", i)
	}
	return out
}

func TestANewNodeTakesKeysOnlyForItself(t *testing.T) {
	r := NewRing([]string{"node-0", "node-1", "node-2", "node-3"}, 100)
	ks := keys(20000)
	before := make([]string, len(ks))
	for i, k := range ks {
		before[i] = r.NodeFor(k)
	}
	r.Add("node-4")
	moved := 0
	for i, k := range ks {
		if after := r.NodeFor(k); after != before[i] {
			moved++
			if after != "node-4" {
				t.Fatalf("%s moved from %s to %s, not to the new node", k, before[i], after)
			}
		}
	}
	if frac := float64(moved) / float64(len(ks)); frac < 0.15 || frac > 0.3 {
		t.Errorf("moved %.3f of the keys, want about 1/5", frac)
	}
	r.Remove("node-4")
	for i, k := range ks {
		if r.NodeFor(k) != before[i] {
			t.Fatalf("%s did not return to %s after the node left", k, before[i])
		}
	}
}

func TestModuloMovesMostKeysAndJumpAboutAFifth(t *testing.T) {
	ks := keys(20000)
	modulo, jump := 0, 0
	for _, k := range ks {
		h := Hash32(k)
		if h%4 != h%5 {
			modulo++
		}
		k64 := Key64(k)
		a, b := JumpHash(k64, 4), JumpHash(k64, 5)
		if a != b {
			jump++
			if b != 4 {
				t.Fatalf("jump hash moved %s to bucket %d, not the new bucket", k, b)
			}
		}
	}
	if float64(modulo)/float64(len(ks)) < 0.75 {
		t.Errorf("mod N moved %d of %d, want most", modulo, len(ks))
	}
	if frac := float64(jump) / float64(len(ks)); frac < 0.18 || frac > 0.22 {
		t.Errorf("jump moved %.3f, want about 1/5", frac)
	}
}
