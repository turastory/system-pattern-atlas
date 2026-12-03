// Package loadleveling puts a queue between producers and a service so the service works at
// its own pace:
//
//   - Queue is a bounded buffer. Publish refuses a message once the queue holds MaxLength of
//     them (like RabbitMQ x-overflow reject-publish, where the publisher gets a nack), so the
//     limit reaches the producer instead of the queue growing.
//   - Run starts a fixed number of consumers that take messages as they finish the last one.
//   - DesiredConsumers sizes the consumer pool from the backlog with the AWS target tracking
//     rule for SQS: target backlog per instance = acceptable latency / time per message.
package loadleveling

import (
	"context"
	"errors"
	"sync"
	"time"
)

// ErrQueueFull is returned by Publish when the queue holds MaxLength messages.
var ErrQueueFull = errors.New("loadleveling: queue full, message rejected")

type Message[T any] struct {
	Body       T
	EnqueuedAt time.Time
}

// Queue is a FIFO with room for MaxLength messages.
type Queue[T any] struct {
	ch chan Message[T]
}

func NewQueue[T any](maxLength int) *Queue[T] {
	return &Queue[T]{ch: make(chan Message[T], maxLength)}
}

// Publish enqueues body or returns ErrQueueFull at once; it never waits.
func (q *Queue[T]) Publish(body T, now time.Time) error {
	select {
	case q.ch <- Message[T]{Body: body, EnqueuedAt: now}:
		return nil
	default:
		return ErrQueueFull
	}
}

// Len reports the messages waiting.
func (q *Queue[T]) Len() int { return len(q.ch) }

// Run starts consumers goroutines that take messages one at a time and pass them to handle,
// until ctx is done. It returns once they have all stopped.
func (q *Queue[T]) Run(ctx context.Context, consumers int, handle func(Message[T])) {
	var wg sync.WaitGroup
	for range consumers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				select {
				case <-ctx.Done():
					return
				case m := <-q.ch:
					handle(m)
				}
			}
		}()
	}
	wg.Wait()
}

// AcceptableBacklogPerConsumer is how many messages one consumer may hold back within
// acceptableLatency when each takes perMessage.
func AcceptableBacklogPerConsumer(acceptableLatency, perMessage time.Duration) int {
	return int(acceptableLatency / perMessage)
}

// DesiredConsumers is the consumer count that keeps backlog per consumer at targetBacklog,
// between minimum and maximum. The maximum keeps consumers from passing the overload on to the
// service they call.
func DesiredConsumers(backlog, targetBacklog, minimum, maximum int) int {
	needed := (backlog + targetBacklog - 1) / targetBacklog
	return min(maximum, max(minimum, needed))
}
