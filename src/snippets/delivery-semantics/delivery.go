// Package delivery shows where at-most-once, at-least-once and exactly-once (inside Kafka) come
// from in a consume-transform-produce loop, and the broker rules the last one relies on. The same
// rules as deliverySemantics.ts in this folder; settings in processor.properties.
//
// https://kafka.apache.org/41/design/design/ (Message Delivery Semantics)
package delivery

import (
	"context"
	"errors"
)

type InputRecord struct {
	Offset int64
	Value  string
}

// PartitionConsumer reads one partition with enable.auto.commit=false.
type PartitionConsumer interface {
	// Poll returns the next record after the consumer's position; ok is false when caught up.
	Poll(ctx context.Context) (rec InputRecord, ok bool, err error)
	// CommitSync stores the offset the group restarts from after a crash.
	CommitSync(ctx context.Context, nextOffset int64) error
}

// Handler does the work for one record: writes output, calls other services, sends mail.
type Handler func(ctx context.Context, rec InputRecord) error

// ProcessAtMostOnce commits, then processes. A crash in between skips the record for good.
func ProcessAtMostOnce(ctx context.Context, c PartitionConsumer, handle Handler) (bool, error) {
	rec, ok, err := c.Poll(ctx)
	if err != nil || !ok {
		return false, err
	}
	if err := c.CommitSync(ctx, rec.Offset+1); err != nil {
		return false, err
	}
	return true, handle(ctx, rec)
}

// ProcessAtLeastOnce processes, then commits. A crash in between makes the restarted consumer
// read the record again, so the handler must tolerate repeats.
func ProcessAtLeastOnce(ctx context.Context, c PartitionConsumer, handle Handler) (bool, error) {
	rec, ok, err := c.Poll(ctx)
	if err != nil || !ok {
		return false, err
	}
	if err := handle(ctx, rec); err != nil {
		return false, err
	}
	return true, c.CommitSync(ctx, rec.Offset+1)
}

// TransactionalProducer is the subset of a Kafka producer with transactional.id set.
type TransactionalProducer interface {
	BeginTransaction() error
	Send(ctx context.Context, value string) error
	// SendOffsetsToTransaction makes the input position commit only if the transaction does.
	SendOffsetsToTransaction(ctx context.Context, nextOffset int64) error
	CommitTransaction(ctx context.Context) error
	AbortTransaction(ctx context.Context) error
}

// ProcessExactlyOnceInKafka commits the output records and the input position in one
// transaction. handle gets send for output records; anything else it does (an HTTP call, an
// email) is outside the transaction and runs again when the record is retried.
func ProcessExactlyOnceInKafka(
	ctx context.Context,
	c PartitionConsumer,
	p TransactionalProducer,
	handle func(ctx context.Context, rec InputRecord, send func(string) error) error,
) (bool, error) {
	rec, ok, err := c.Poll(ctx)
	if err != nil || !ok {
		return false, err
	}
	if err := p.BeginTransaction(); err != nil {
		return false, err
	}
	err = handle(ctx, rec, func(v string) error { return p.Send(ctx, v) })
	if err == nil {
		err = p.SendOffsetsToTransaction(ctx, rec.Offset+1)
	}
	if err == nil {
		err = p.CommitTransaction(ctx)
	}
	if err != nil {
		return false, errors.Join(err, p.AbortTransaction(ctx))
	}
	return true, nil
}

// ---------- The broker rules, in memory ----------

type TransactionState string

const (
	Open      TransactionState = "open"
	Committed TransactionState = "committed"
	Aborted   TransactionState = "aborted"
)

type LogRecord struct {
	Offset        int64
	Value         string
	TransactionID string // empty outside a transaction
}

// ProducerBatch identifies a send when idempotence is on. A retry resends the same sequence.
type ProducerBatch struct {
	ProducerID int64
	Sequence   int32
}

// ErrOutOfOrderSequence is a gap in a producer's sequence numbers.
var ErrOutOfOrderSequence = errors.New("OutOfOrderSequenceException")

// PartitionLog is one partition with the idempotent-producer and transaction rules.
type PartitionLog struct {
	records      []LogRecord
	lastSequence map[int64]int32
	transactions map[string]TransactionState
}

func NewPartitionLog() *PartitionLog {
	return &PartitionLog{lastSequence: map[int64]int32{}, transactions: map[string]TransactionState{}}
}

// Append writes a record. With a batch, a sequence at or below the producer's last one is a
// resend (KIP-98: a duplicate the producer can ignore): duplicate=true and it is not written
// again. Only the last sequence is kept here; a real broker keeps the last 5 batches per producer.
func (l *PartitionLog) Append(value string, batch *ProducerBatch, transactionID string) (duplicate bool, err error) {
	if batch != nil {
		last, seen := l.lastSequence[batch.ProducerID]
		if !seen {
			last = -1
		}
		if batch.Sequence <= last {
			return true, nil
		}
		if batch.Sequence != last+1 {
			return false, ErrOutOfOrderSequence
		}
		l.lastSequence[batch.ProducerID] = batch.Sequence
	}
	if transactionID != "" {
		if _, ok := l.transactions[transactionID]; !ok {
			l.transactions[transactionID] = Open
		}
	}
	l.records = append(l.records, LogRecord{Offset: int64(len(l.records)), Value: value, TransactionID: transactionID})
	return false, nil
}

// EndTransaction writes the commit or abort marker; a finished transaction stays as it is.
func (l *PartitionLog) EndTransaction(transactionID string, result TransactionState) {
	if l.transactions[transactionID] == Open {
		l.transactions[transactionID] = result
	}
}

// ReadCommitted returns what an isolation.level=read_committed consumer reads: it stops at the
// first record of an open transaction and skips aborted ones.
func (l *PartitionLog) ReadCommitted() []LogRecord {
	var visible []LogRecord
	for _, r := range l.records {
		if r.TransactionID == "" {
			visible = append(visible, r)
			continue
		}
		switch l.transactions[r.TransactionID] {
		case Open:
			return visible
		case Committed:
			visible = append(visible, r)
		}
	}
	return visible
}

// ReadUncommitted returns every record, aborted ones included (the default isolation.level).
func (l *PartitionLog) ReadUncommitted() []LogRecord {
	return append([]LogRecord(nil), l.records...)
}
