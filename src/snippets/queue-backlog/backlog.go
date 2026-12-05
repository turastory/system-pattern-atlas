// Package queuebacklog has the arithmetic of a queue backlog and a consumer-side queue that
// keeps old messages from eating the capacity a backlog needs to drain:
//
//   - LittlesLaw: the average number of messages in the system is the arrival rate times the
//     average time each one spends there (L = λW).
//   - DrainTime: once arrivals fall back below the processing rate, a backlog shrinks only by
//     the spare rate, so draining it takes backlog / (processing rate - arrival rate).
//   - Queue keeps messages in arrival order. Take first drops messages older than TTL (they
//     sit at the front), then returns the oldest (FIFO) or the newest (LIFO) message.
package queuebacklog

import (
	"math"
	"time"
)

// Order says which waiting message Take returns.
type Order int

const (
	FIFO Order = iota
	LIFO
)

// Message is a queued body with the time it entered the queue.
type Message[T any] struct {
	Body       T
	EnqueuedAt time.Time
}

// LittlesLaw returns the average number of messages in the system.
func LittlesLaw(arrivalPerSecond float64, averageTimeInSystem time.Duration) float64 {
	return arrivalPerSecond * averageTimeInSystem.Seconds()
}

// DrainTime returns how long working through backlog messages takes while new ones still
// arrive. It returns math.MaxInt64 when nothing is left over for the backlog.
func DrainTime(backlog int, arrivalPerSecond, processPerSecond float64) time.Duration {
	if backlog <= 0 {
		return 0
	}
	spare := processPerSecond - arrivalPerSecond
	if spare <= 0 {
		return time.Duration(math.MaxInt64)
	}
	return time.Duration(float64(backlog) / spare * float64(time.Second))
}

// Queue is not safe for concurrent use; guard it with a mutex when several goroutines share it.
type Queue[T any] struct {
	Order Order
	// TTL drops messages that waited longer than this. Zero keeps every message.
	TTL time.Duration
	// OnExpired, when set, receives each dropped message, e.g. to send it to a dead-letter queue.
	OnExpired func(Message[T])

	items []Message[T]
}

// Len returns the number of waiting messages.
func (q *Queue[T]) Len() int { return len(q.items) }

// Push adds a message that arrived at now.
func (q *Queue[T]) Push(body T, now time.Time) {
	q.items = append(q.items, Message[T]{Body: body, EnqueuedAt: now})
}

// Expire drops every message older than TTL and returns how many it dropped.
func (q *Queue[T]) Expire(now time.Time) int {
	if q.TTL <= 0 {
		return 0
	}
	dropped := 0
	for dropped < len(q.items) && now.Sub(q.items[dropped].EnqueuedAt) > q.TTL {
		if q.OnExpired != nil {
			q.OnExpired(q.items[dropped])
		}
		dropped++
	}
	q.items = q.items[dropped:]
	return dropped
}

// Take returns the next message to process after dropping expired ones.
func (q *Queue[T]) Take(now time.Time) (Message[T], bool) {
	q.Expire(now)
	if len(q.items) == 0 {
		return Message[T]{}, false
	}
	if q.Order == LIFO {
		last := q.items[len(q.items)-1]
		q.items = q.items[:len(q.items)-1]
		return last, true
	}
	first := q.items[0]
	q.items = q.items[1:]
	return first, true
}

// OldestAge returns how long the oldest waiting message has waited, 0 when the queue is empty.
func (q *Queue[T]) OldestAge(now time.Time) time.Duration {
	if len(q.items) == 0 {
		return 0
	}
	return now.Sub(q.items[0].EnqueuedAt)
}
