// Package fairqueue keeps one tenant's burst from starving the others on a shared server, with
// the shuffle sharding and fair queuing of Kubernetes API Priority and Fairness:
//   - At most ConcurrencyLimit requests run at once. Without a free seat, a request waits in the
//     shortest of its flow's HandSize queues, dealt from Queues queues by a hash of the flow.
//   - When every seat is taken and that queue holds QueueLengthLimit requests, Admit returns
//     ErrRejected (HTTP 429 in Kubernetes).
//   - A freed seat goes to the next non-empty queue in turn (round robin). Kubernetes instead
//     picks the queue whose oldest request has the earliest virtual finish time.
//
// DealHand is Kubernetes' shufflesharding.Dealer.Deal. Kubernetes hashes the flow with SHA-256;
// this package uses FNV-1a from hash/fnv.
package fairqueue

import (
	"errors"
	"hash/fnv"
	"sync"
)

type Config struct {
	Queues           int // queues
	HandSize         int // handSize
	QueueLengthLimit int // queueLengthLimit
	ConcurrencyLimit int
}

var ErrRejected = errors.New("too many requests")

// DealHand deals handSize distinct cards from a deck of deckSize using hashValue.
func DealHand(hashValue uint64, deckSize, handSize int) []int {
	remainders := make([]int, handSize)
	for i := range remainders {
		size := uint64(deckSize - i)
		remainders[i] = int(hashValue % size)
		hashValue /= size
	}
	hand := make([]int, handSize)
	for i, card := range remainders {
		for j := i; j > 0; j-- {
			if card >= remainders[j-1] {
				card++
			}
		}
		hand[i] = card
	}
	return hand
}

// FlowHash is the 64-bit FNV-1a hash of a flow name.
func FlowHash(flow string) uint64 {
	h := fnv.New64a()
	h.Write([]byte(flow))
	return h.Sum64()
}

type waiter struct{ ready chan struct{} }

type QueueSet struct {
	cfg      Config
	mu       sync.Mutex
	queues   [][]*waiter
	running  int
	enqueues int
	next     int
}

func New(cfg Config) *QueueSet {
	return &QueueSet{cfg: cfg, queues: make([][]*waiter, cfg.Queues)}
}

// Admit waits for a seat and returns a release function, or returns ErrRejected at once.
func (s *QueueSet) Admit(flow string) (release func(), err error) {
	s.mu.Lock()
	hand := DealHand(FlowHash(flow), s.cfg.Queues, s.cfg.HandSize)
	offset := s.enqueues % len(hand)
	s.enqueues++
	best := hand[offset]
	for i := 1; i < len(hand); i++ {
		if q := hand[(offset+i)%len(hand)]; len(s.queues[q]) < len(s.queues[best]) {
			best = q
		}
	}
	if s.running >= s.cfg.ConcurrencyLimit && len(s.queues[best]) >= s.cfg.QueueLengthLimit {
		s.mu.Unlock()
		return nil, ErrRejected
	}
	w := &waiter{ready: make(chan struct{})}
	s.queues[best] = append(s.queues[best], w)
	s.dispatchLocked()
	s.mu.Unlock()
	<-w.ready
	return s.release, nil
}

func (s *QueueSet) release() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.running--
	s.dispatchLocked()
}

func (s *QueueSet) dispatchLocked() {
	for s.running < s.cfg.ConcurrencyLimit {
		q := -1
		for i := range s.queues {
			if c := (s.next + i) % len(s.queues); len(s.queues[c]) > 0 {
				q = c
				break
			}
		}
		if q < 0 {
			return
		}
		w := s.queues[q][0]
		s.queues[q] = s.queues[q][1:]
		s.running++
		s.next = (q + 1) % len(s.queues)
		close(w.ready)
	}
}
