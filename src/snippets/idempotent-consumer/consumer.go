// Package consumer is an idempotent message consumer on database/sql (PostgreSQL SQL): each
// message id is recorded in the same transaction as the message's effect, so a message
// delivered again after a crash between COMMIT and ack is skipped. Tables: processed_messages.sql.
package consumer

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

type Message struct {
	ID           string // set by the producer, the same on every redelivery
	AccountID    string
	AmountCents  int64 // points to add (not idempotent by itself)
	BalanceCents int64 // the balance after this event, for ApplySnapshot
	Version      int64
}

// ProcessOnce applies msg at most once per (consumer, message id). It reports false for a copy
// whose id is already recorded. A crash before COMMIT leaves neither the id nor the effect.
func ProcessOnce(ctx context.Context, db *sql.DB, consumer string, msg Message,
	apply func(context.Context, *sql.Tx, Message) error) (bool, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback() // no-op after Commit

	// ON CONFLICT DO NOTHING: a duplicate inserts 0 rows instead of aborting the transaction.
	res, err := tx.ExecContext(ctx,
		`INSERT INTO processed_messages (consumer, message_id) VALUES ($1, $2)
		 ON CONFLICT (consumer, message_id) DO NOTHING`, consumer, msg.ID)
	if err != nil {
		return false, fmt.Errorf("record %s: %w", msg.ID, err)
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return false, err // a duplicate: already applied
	}
	if err := apply(ctx, tx, msg); err != nil {
		return false, fmt.Errorf("apply %s: %w", msg.ID, err)
	}
	return true, tx.Commit()
}

// CreditPoints adds the message's points. Applying it twice gives the wrong balance, so it
// runs only inside ProcessOnce.
func CreditPoints(ctx context.Context, tx *sql.Tx, msg Message) error {
	_, err := tx.ExecContext(ctx,
		`UPDATE accounts SET balance_cents = balance_cents + $2 WHERE id = $1`,
		msg.AccountID, msg.AmountCents)
	return err
}

// ApplySnapshot is idempotent by itself: the event carries the new balance and its version,
// and the update only moves forward. A repeat or an older event changes nothing (false).
func ApplySnapshot(ctx context.Context, db *sql.DB, msg Message) (bool, error) {
	res, err := db.ExecContext(ctx,
		`UPDATE accounts SET balance_cents = $2, version = $3 WHERE id = $1 AND version < $3`,
		msg.AccountID, msg.BalanceCents, msg.Version)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n == 1, err
}

// Delivery is one received message. Ack commits the Kafka offset or deletes the SQS message.
type Delivery interface {
	Message() Message
	Ack(ctx context.Context) error
}

// Source hands out deliveries; ok is false when nothing is waiting.
type Source interface {
	Next(ctx context.Context) (d Delivery, ok bool, err error)
}

// Consume handles deliveries until the source is empty, acking each only after handle has
// committed. Acking first would lose a message on a crash; acking after means a crash between
// COMMIT and ack delivers it again, and handle must skip it.
func Consume(ctx context.Context, src Source, handle func(context.Context, Message) (bool, error)) error {
	for {
		d, ok, err := src.Next(ctx)
		if err != nil || !ok {
			return err
		}
		if _, err := handle(ctx, d.Message()); err != nil {
			return err // not acked: the broker delivers it again
		}
		if err := d.Ack(ctx); err != nil {
			return err
		}
	}
}

// Purge deletes ids older than retention. A copy that arrives after its id is gone is applied
// again, so retention must exceed the longest time a redelivery can take.
func Purge(ctx context.Context, db *sql.DB, retention time.Duration) (int64, error) {
	res, err := db.ExecContext(ctx,
		`DELETE FROM processed_messages WHERE processed_at < now() - $1::interval`,
		fmt.Sprintf("%d milliseconds", retention.Milliseconds()))
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
