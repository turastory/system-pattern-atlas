package causal

import (
	"slices"
	"testing"
)

var causalOptions = Options{CheckDependencies: true, LastWriterWins: true}

func TestReplyWaitsForPost(t *testing.T) {
	r1, r2, r3 := NewReplica("r1", causalOptions), NewReplica("r2", causalOptions), NewReplica("r3", causalOptions)
	var alice, bob, carol Session
	post := r1.Put(&alice, "q", "post", "lost my ring")
	r2.Receive(post)
	if _, ok := r2.Get(&bob, "post"); !ok {
		t.Fatal("bob should read the post on r2")
	}
	reply := r2.Put(&bob, "r", "reply", "found it?")
	if !slices.Equal(reply.Deps, []string{"q"}) {
		t.Fatalf("reply deps = %v, want [q]", reply.Deps)
	}

	if got := r3.Receive(reply); len(got) != 0 {
		t.Fatalf("reply applied before its post: %v", got)
	}
	if _, ok := r3.Get(&carol, "reply"); ok {
		t.Fatal("carol sees the reply without the post")
	}
	if got := r3.Receive(post); !slices.Equal(got, []string{"q", "r"}) {
		t.Fatalf("applied %v, want [q r]", got)
	}
	if w, ok := r3.Get(&carol, "reply"); !ok || w.ID != "r" {
		t.Fatal("carol should now read the reply")
	}
}

func TestWithoutDependencyCheckReplyComesFirst(t *testing.T) {
	r3 := NewReplica("r3", Options{LastWriterWins: true})
	r3.Receive(Write{ID: "r", Key: "reply", Value: "found it?", Stamp: Stamp{2, "r2"}, Deps: []string{"q"}})
	var carol Session
	_, hasReply := r3.Get(&carol, "reply")
	_, hasPost := r3.Get(&carol, "post")
	if !hasReply || hasPost {
		t.Fatalf("reply=%v post=%v, want the reply without the post", hasReply, hasPost)
	}
}

func TestConcurrentWrites(t *testing.T) {
	for _, tc := range []struct {
		lww  bool
		want []string
	}{{false, []string{"b", "a"}}, {true, []string{"b", "b"}}} {
		r1 := NewReplica("r1", Options{CheckDependencies: true, LastWriterWins: tc.lww})
		r2 := NewReplica("r2", Options{CheckDependencies: true, LastWriterWins: tc.lww})
		a := r1.Put(&Session{}, "a", "title", "a")
		b := r2.Put(&Session{}, "b", "title", "b")
		r1.Receive(b)
		r2.Receive(a)
		var got []string
		for _, r := range []*Replica{r1, r2} {
			w, _ := r.Get(&Session{}, "title")
			got = append(got, w.Value)
		}
		if !slices.Equal(got, tc.want) {
			t.Fatalf("lww=%v: got %v, want %v", tc.lww, got, tc.want)
		}
	}
}

func TestLamportClockAdvances(t *testing.T) {
	r1 := NewReplica("r1", causalOptions)
	r1.Receive(Write{ID: "x", Key: "k", Value: "x", Stamp: Stamp{7, "r9"}})
	if got := r1.Put(&Session{}, "y", "k", "y").Stamp; got != (Stamp{8, "r1"}) {
		t.Fatalf("stamp = %v, want {8 r1}", got)
	}
}
