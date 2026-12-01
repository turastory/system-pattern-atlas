// Package deadletter shows consumer-side dead-lettering for a log such as Kafka, where the broker
// has no redrive policy: the consumer retries a record in place a few times, then publishes it to
// a dead-letter topic with the context needed to replay it, and commits past it so the partition
// moves on. Spring Kafka's DefaultErrorHandler with DeadLetterPublishingRecoverer works this way
// (10 attempts by default, topic <original>-dlt, same partition).
//
// deadLetterQueue.ts in this folder shows the broker-side version (Amazon SQS redrive policy).
package deadletter

import (
	"context"
	"errors"
	"fmt"
	"time"
)

type Record struct {
	Topic     string
	Partition int32
	Offset    int64
	Key       []byte
	Value     []byte
	Timestamp time.Time
}

// DeadLetter is what goes to the dead-letter topic: the original record untouched plus headers
// that say where it came from and why it failed, so it can be found, fixed and replayed.
type DeadLetter struct {
	Topic     string // <original>-dlt
	Partition int32  // same partition: the dead-letter topic needs at least as many partitions
	Key       []byte
	Value     []byte
	Headers   map[string]string
}

// Header names, following Spring Kafka's KafkaHeaders.DLT_* constants.
const (
	HeaderOriginalTopic     = "kafka_dlt-original-topic"
	HeaderOriginalPartition = "kafka_dlt-original-partition"
	HeaderOriginalOffset    = "kafka_dlt-original-offset"
	HeaderOriginalTimestamp = "kafka_dlt-original-timestamp"
	HeaderConsumerGroup     = "kafka_dlt-original-consumer-group"
	HeaderExceptionMessage  = "kafka_dlt-exception-message"
	HeaderAttempts          = "attempts"
)

type Publisher interface {
	Publish(ctx context.Context, dl DeadLetter) error
}

type Handler func(ctx context.Context, rec Record) error

// ErrNotRetryable marks failures that no retry can fix (a payload that doesn't parse, a
// validation error). They skip the remaining attempts.
var ErrNotRetryable = errors.New("not retryable")

type Config struct {
	ConsumerGroup string
	// MaxAttempts counts the first delivery. Spring Kafka's default is 10 (FixedBackOff(0, 9)).
	MaxAttempts int
	Backoff     time.Duration
	Sleep       func(time.Duration) // time.Sleep in production; a no-op in tests
}

// Result tells the caller what happened; in every case it may commit offset+1 afterwards.
type Result struct {
	Attempts     int
	DeadLettered bool
}

// Handle runs handler with up to MaxAttempts attempts. While it retries, the partition behind
// this record waits, so keep MaxAttempts*Backoff well under max.poll.interval.ms. When the
// attempts run out it publishes a DeadLetter; if that publish fails, it returns the error and the
// caller must not commit, or the record is lost.
func Handle(ctx context.Context, cfg Config, pub Publisher, rec Record, handler Handler) (Result, error) {
	var lastErr error
	attempts := 0
	for attempts < cfg.MaxAttempts {
		attempts++
		lastErr = handler(ctx, rec)
		if lastErr == nil {
			return Result{Attempts: attempts}, nil
		}
		if errors.Is(lastErr, ErrNotRetryable) {
			break
		}
		if attempts < cfg.MaxAttempts && cfg.Backoff > 0 {
			cfg.Sleep(cfg.Backoff)
		}
	}
	dl := DeadLetter{
		Topic:     rec.Topic + "-dlt",
		Partition: rec.Partition,
		Key:       rec.Key,
		Value:     rec.Value,
		Headers: map[string]string{
			HeaderOriginalTopic:     rec.Topic,
			HeaderOriginalPartition: fmt.Sprint(rec.Partition),
			HeaderOriginalOffset:    fmt.Sprint(rec.Offset),
			HeaderOriginalTimestamp: rec.Timestamp.UTC().Format(time.RFC3339Nano),
			HeaderConsumerGroup:     cfg.ConsumerGroup,
			HeaderExceptionMessage:  lastErr.Error(),
			HeaderAttempts:          fmt.Sprint(attempts),
		},
	}
	if err := pub.Publish(ctx, dl); err != nil {
		return Result{Attempts: attempts}, fmt.Errorf("dead-letter publish failed, do not commit: %w", err)
	}
	return Result{Attempts: attempts, DeadLettered: true}, nil
}

// Replay sends dead letters back to their original topic (after the bug is fixed). They land
// behind newer records of the same key, so the handler must accept an older event arriving late,
// for example by comparing a version.
func Replay(ctx context.Context, letters []DeadLetter, send func(ctx context.Context, topic string, key, value []byte) error) (int, error) {
	for i, dl := range letters {
		if err := send(ctx, dl.Headers[HeaderOriginalTopic], dl.Key, dl.Value); err != nil {
			return i, err
		}
	}
	return len(letters), nil
}
