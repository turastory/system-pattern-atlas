// Package causal is a causally consistent replicated key-value store in the style of COPS
// (Lloyd et al., SOSP 2011): a session's next write depends on everything the session read or
// wrote, and a replica holds a remote write back until its dependencies are applied locally.
// Concurrent writes to one key converge with last writer wins on Lamport timestamps.
// Same rules as causalStore.ts in this folder.
//
// https://www.cs.cmu.edu/~dga/papers/cops-sosp2011.pdf
package causal

// Stamp is a Lamport timestamp; Replica breaks ties between equal counters.
type Stamp struct {
	Counter int
	Replica string
}

// Later reports whether a was made after b in Lamport order.
func (a Stamp) Later(b Stamp) bool {
	if a.Counter != b.Counter {
		return a.Counter > b.Counter
	}
	return a.Replica > b.Replica
}

// Write is one put with the ids of the writes it causally depends on.
type Write struct {
	ID    string
	Key   string
	Value string
	Stamp Stamp
	Deps  []string
}

// Session collects what one client has read or written: its next write's dependencies.
type Session struct {
	seen  map[string]bool
	order []string
}

// Context returns the session's dependencies in the order it observed them.
func (s *Session) Context() []string { return append([]string(nil), s.order...) }

func (s *Session) observe(w Write) {
	if s.seen == nil {
		s.seen = map[string]bool{}
	}
	if !s.seen[w.ID] {
		s.seen[w.ID] = true
		s.order = append(s.order, w.ID)
	}
}

// Options choose how a replica applies remote writes.
type Options struct {
	// CheckDependencies holds a remote write back until its dependencies are applied.
	CheckDependencies bool
	// LastWriterWins keeps the write with the later stamp; otherwise the last one to arrive wins.
	LastWriterWins bool
}

// Replica holds the whole key space.
type Replica struct {
	Name    string
	options Options
	clock   int
	applied map[string]bool
	values  map[string]Write
	held    []Write
}

// NewReplica returns an empty replica.
func NewReplica(name string, options Options) *Replica {
	return &Replica{Name: name, options: options, applied: map[string]bool{}, values: map[string]Write{}}
}

// Put is a client's write at this replica. It is applied here at once; send it to the others.
func (r *Replica) Put(s *Session, id, key, value string) Write {
	w := Write{ID: id, Key: key, Value: value, Stamp: Stamp{r.clock + 1, r.Name}, Deps: s.Context()}
	r.apply(w)
	s.observe(w)
	return w
}

// Receive takes a write from another replica and returns the ids applied because of it.
func (r *Replica) Receive(w Write) []string {
	if r.applied[w.ID] {
		return nil
	}
	if r.options.CheckDependencies && !r.ready(w) {
		r.held = append(r.held, w)
		return nil
	}
	r.apply(w)
	done := []string{w.ID}
	// Applying one write may release held writes, and those may release more.
	for released := true; released; {
		released = false
		for i, h := range r.held {
			if r.ready(h) {
				r.held = append(r.held[:i:i], r.held[i+1:]...)
				r.apply(h)
				done = append(done, h.ID)
				released = true
				break
			}
		}
	}
	return done
}

// Get reads key here; the session now depends on what it read.
func (r *Replica) Get(s *Session, key string) (Write, bool) {
	w, ok := r.values[key]
	if ok {
		s.observe(w)
	}
	return w, ok
}

// Waiting returns the writes held back for missing dependencies.
func (r *Replica) Waiting() []Write { return append([]Write(nil), r.held...) }

func (r *Replica) ready(w Write) bool {
	for _, dep := range w.Deps {
		if !r.applied[dep] {
			return false
		}
	}
	return true
}

func (r *Replica) apply(w Write) {
	r.applied[w.ID] = true
	r.clock = max(r.clock, w.Stamp.Counter)
	if current, ok := r.values[w.Key]; ok && r.options.LastWriterWins && current.Stamp.Later(w.Stamp) {
		return
	}
	r.values[w.Key] = w
}
