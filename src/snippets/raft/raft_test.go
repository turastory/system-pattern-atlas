package raft

import "testing"

func logOf(terms ...uint64) []Entry {
	log := make([]Entry, len(terms))
	for i, term := range terms {
		log[i] = Entry{Term: term}
	}
	return log
}

func repeat(term uint64, count int) []uint64 {
	terms := make([]uint64, count)
	for i := range terms {
		terms[i] = term
	}
	return terms
}

func TestElectionTimeout(t *testing.T) {
	for range 1000 {
		if got := ElectionTimeout(1000); got < 1000 || got >= 2000 {
			t.Fatalf("timeout %d outside [1000, 2000)", got)
		}
	}
}

// The recorded restriction run: e1 at [logterm 2, index 208] rejected e3 at [logterm 2, index 8].
func TestElectionRestriction(t *testing.T) {
	if IsUpToDate(Last{Index: 8, Term: 2}, Last{Index: 208, Term: 2}) {
		t.Fatal("a shorter log with the same last term must not be up to date")
	}
	if !IsUpToDate(Last{Index: 3, Term: 3}, Last{Index: 208, Term: 2}) {
		t.Fatal("a higher last term must be up to date")
	}
	v := &Voter{Term: 2, Log: logOf(1, 2)}
	last := LastOf(v.Log)
	if !v.GrantVote(3, "e1", last) || v.GrantVote(3, "e3", last) || !v.GrantVote(4, "e3", last) {
		t.Fatal("one vote per term")
	}
}

// The recorded conflict run: e2 held x=minority at index 11 in term 2; the term-3 leader sent
// its own entries from index 11.
func TestAppendEntriesConflict(t *testing.T) {
	old := logOf(repeat(2, 11)...)
	got, conflict, ok := AppendEntries(old, 10, 2, logOf(3, 3))
	if !ok || conflict == nil || *conflict != (Conflict{Index: 11, Existing: 2, Conflicting: 3}) {
		t.Fatalf("conflict %+v ok %v", conflict, ok)
	}
	if len(got) != 12 || got[10].Term != 3 || got[11].Term != 3 {
		t.Fatalf("log %+v", got)
	}
	if _, _, ok := AppendEntries(logOf(1, 1), 3, 1, nil); ok {
		t.Fatal("a missing previous entry must be refused")
	}
	if _, _, ok := AppendEntries(logOf(1, 1), 2, 2, nil); ok {
		t.Fatal("a previous entry of another term must be refused")
	}
}

func TestCommitIndex(t *testing.T) {
	// The recorded commit run: e1 and e2 at 10, e3 cut off at 9.
	if got := CommitIndex(logOf(repeat(2, 10)...), []uint64{10, 10, 9}, 2, 9); got != 10 {
		t.Fatalf("commit %d", got)
	}
	log := logOf(append(repeat(2, 10), 3)...)
	if got := CommitIndex(log, []uint64{11, 10, 10}, 3, 9); got != 9 {
		t.Fatalf("older-term entries must not commit by count: %d", got)
	}
	if got := CommitIndex(log, []uint64{11, 11, 10}, 3, 9); got != 11 {
		t.Fatalf("commit %d", got)
	}
}
