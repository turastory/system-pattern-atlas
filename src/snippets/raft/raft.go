// Package raft holds the rules at the core of Raft (Ongaro and Ousterhout, "In Search of an
// Understandable Consensus Algorithm", sections 5.2 to 5.4) as functions over a member's log:
// the randomized election timeout, the vote a member gives, the consistency check a follower
// runs on AppendEntries and how a leader advances its commit index.
//
// Persisting the term, the vote and the log before answering is left to the caller.
package raft

import "math/rand/v2"

// Entry is one log entry. The log is 1-indexed: entry i is at log[i-1].
type Entry struct {
	Term    uint64
	Command string
}

// Last is the index and term of a log's last entry.
type Last struct {
	Index uint64
	Term  uint64
}

// LastOf returns the last entry's index and term, 0 and 0 for an empty log.
func LastOf(log []Entry) Last {
	if len(log) == 0 {
		return Last{}
	}
	return Last{Index: uint64(len(log)), Term: log[len(log)-1].Term}
}

// TermAt returns the term of entry index, 0 before the first entry; ok is false past the end.
func TermAt(log []Entry, index uint64) (term uint64, ok bool) {
	if index == 0 {
		return 0, true
	}
	if index > uint64(len(log)) {
		return 0, false
	}
	return log[index-1].Term, true
}

// ElectionTimeout is etcd raft's randomized timeout: the setting plus a random part below the
// setting, so it falls in [timeout, 2 x timeout).
func ElectionTimeout(timeout int) int {
	return timeout + rand.IntN(timeout)
}

// IsUpToDate is the election restriction (5.4.1): a higher last term wins; with equal last
// terms the longer log wins.
func IsUpToDate(candidate, voter Last) bool {
	if candidate.Term != voter.Term {
		return candidate.Term > voter.Term
	}
	return candidate.Index >= voter.Index
}

// Voter is the state a member consults to answer RequestVote.
type Voter struct {
	Term     uint64
	VotedFor string
	Log      []Entry
}

// GrantVote answers RequestVote (5.2, 5.4.1): one vote per term, only for an up-to-date log.
func (v *Voter) GrantVote(term uint64, candidate string, last Last) bool {
	if term < v.Term {
		return false
	}
	if term > v.Term {
		v.Term, v.VotedFor = term, ""
	}
	if v.VotedFor != "" && v.VotedFor != candidate {
		return false
	}
	if !IsUpToDate(last, LastOf(v.Log)) {
		return false
	}
	v.VotedFor = candidate
	return true
}

// Conflict is the first entry an append replaced, as etcd logs "found conflict at index".
type Conflict struct {
	Index, Existing, Conflicting uint64
}

// AppendEntries runs the consistency check (5.3): it refuses unless the log holds an entry at
// prevIndex with prevTerm. Otherwise it deletes the first entry that differs from the leader's
// and everything after it, then appends what is new. Matching entries are kept.
func AppendEntries(log []Entry, prevIndex, prevTerm uint64, entries []Entry) ([]Entry, *Conflict, bool) {
	if term, ok := TermAt(log, prevIndex); !ok || term != prevTerm {
		return log, nil, false
	}
	next := append([]Entry(nil), log...)
	var conflict *Conflict
	for offset, entry := range entries {
		index := prevIndex + uint64(offset) + 1
		existing, ok := TermAt(next, index)
		if ok && existing == entry.Term {
			continue
		}
		if ok && conflict == nil {
			conflict = &Conflict{Index: index, Existing: existing, Conflicting: entry.Term}
		}
		next = append(next[:index-1], entry)
	}
	return next, conflict, true
}

// CommitIndex is the leader's commit index (5.3, 5.4.2): the highest index stored on a
// majority whose entry is from the current term. match holds the last index known on each
// voting member, the leader included.
func CommitIndex(log []Entry, match []uint64, currentTerm, commit uint64) uint64 {
	sorted := append([]uint64(nil), match...)
	for i := 1; i < len(sorted); i++ {
		for j := i; j > 0 && sorted[j] > sorted[j-1]; j-- {
			sorted[j], sorted[j-1] = sorted[j-1], sorted[j]
		}
	}
	majority := sorted[len(sorted)/2]
	for index := majority; index > commit; index-- {
		if term, ok := TermAt(log, index); ok && term == currentTerm {
			return index
		}
	}
	return commit
}
