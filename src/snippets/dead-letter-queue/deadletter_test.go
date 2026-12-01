package deadletter

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
)

type memPublisher struct {
	letters []DeadLetter
	fail    bool
}

func (p *memPublisher) Publish(_ context.Context, dl DeadLetter) error {
	if p.fail {
		return errors.New("broker unavailable")
	}
	p.letters = append(p.letters, dl)
	return nil
}

func cfg(maxAttempts int) Config {
	return Config{ConsumerGroup: "billing", MaxAttempts: maxAttempts, Backoff: time.Second, Sleep: func(time.Duration) {}}
}

var rec = Record{
	Topic: "orders", Partition: 3, Offset: 41, Key: []byte("customer-42"), Value: []byte(`{"currency":"XYZ"}`),
	Timestamp: time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC),
}

func TestRetriesInPlaceThenDeadLettersWithContext(t *testing.T) {
	pub := &memPublisher{}
	calls := 0
	res, err := Handle(context.Background(), cfg(10), pub, rec, func(context.Context, Record) error {
		calls++
		return errors.New("downstream 503")
	})
	if err != nil {
		t.Fatal(err)
	}
	if calls != 10 || res.Attempts != 10 || !res.DeadLettered {
		t.Fatalf("calls = %d, res = %+v", calls, res)
	}
	dl := pub.letters[0]
	if dl.Topic != "orders-dlt" || dl.Partition != 3 || string(dl.Value) != string(rec.Value) {
		t.Fatalf("dead letter = %+v", dl)
	}
	want := map[string]string{
		HeaderOriginalTopic:     "orders",
		HeaderOriginalPartition: "3",
		HeaderOriginalOffset:    "41",
		HeaderOriginalTimestamp: "2026-12-01T09:00:00Z",
		HeaderConsumerGroup:     "billing",
		HeaderExceptionMessage:  "downstream 503",
		HeaderAttempts:          "10",
	}
	if fmt.Sprint(dl.Headers) != fmt.Sprint(want) {
		t.Fatalf("headers = %v", dl.Headers)
	}
}

func TestSucceedsOnALaterAttempt(t *testing.T) {
	pub := &memPublisher{}
	calls := 0
	res, err := Handle(context.Background(), cfg(3), pub, rec, func(context.Context, Record) error {
		calls++
		if calls < 3 {
			return errors.New("timeout")
		}
		return nil
	})
	if err != nil || res.DeadLettered || res.Attempts != 3 || len(pub.letters) != 0 {
		t.Fatalf("res = %+v, err = %v", res, err)
	}
}

func TestNotRetryableGoesStraightToTheDeadLetterTopic(t *testing.T) {
	pub := &memPublisher{}
	res, err := Handle(context.Background(), cfg(10), pub, rec, func(context.Context, Record) error {
		return fmt.Errorf("unknown currency XYZ: %w", ErrNotRetryable)
	})
	if err != nil || res.Attempts != 1 || !res.DeadLettered {
		t.Fatalf("res = %+v, err = %v", res, err)
	}
}

func TestFailedDeadLetterPublishMustNotBeCommitted(t *testing.T) {
	pub := &memPublisher{fail: true}
	_, err := Handle(context.Background(), cfg(2), pub, rec, func(context.Context, Record) error {
		return errors.New("boom")
	})
	if err == nil {
		t.Fatal("want an error so the caller keeps the offset")
	}
}

func TestReplaySendsToTheOriginalTopic(t *testing.T) {
	pub := &memPublisher{}
	_, _ = Handle(context.Background(), cfg(1), pub, rec, func(context.Context, Record) error { return errors.New("x") })
	var sent []string
	n, err := Replay(context.Background(), pub.letters, func(_ context.Context, topic string, key, _ []byte) error {
		sent = append(sent, topic+"/"+string(key))
		return nil
	})
	if err != nil || n != 1 || sent[0] != "orders/customer-42" {
		t.Fatalf("n = %d, sent = %v, err = %v", n, sent, err)
	}
}
