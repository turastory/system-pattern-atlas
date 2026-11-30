// Package outbox is a transactional outbox on database/sql (PostgreSQL SQL): the order row and
// its message commit in one transaction, a polling relay publishes the message afterwards, and
// the consumer side skips message ids it has already processed.
//
// Tables: see the TypeScript example. The outbox columns use the default names of Debezium's
// Outbox Event Router (id, aggregatetype, aggregateid, type, payload); sent_at is only for the
// polling relay.
package outbox

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"time"
)

type Order struct {
	ID         string `json:"id"`
	CustomerID string `json:"customerId"`
	TotalCents int64  `json:"totalCents"`
}

type Message struct {
	ID            string
	AggregateType string
	AggregateID   string
	Type          string
	Payload       []byte // JSON
}

// Topic is the topic Debezium's Outbox Event Router picks by default, so both relays agree.
func (m Message) Topic() string { return "outbox.event." + m.AggregateType }

// PlaceOrder saves the order and its OrderCreated message in one transaction. Nothing is sent
// to the broker here: a rollback drops both rows, and after COMMIT the relay finds the message.
func PlaceOrder(ctx context.Context, db *sql.DB, order Order, messageID string) (Message, error) {
	payload, err := json.Marshal(order)
	if err != nil {
		return Message{}, err
	}
	msg := Message{ID: messageID, AggregateType: "order", AggregateID: order.ID, Type: "OrderCreated", Payload: payload}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Message{}, err
	}
	defer tx.Rollback() // no-op after Commit

	if _, err := tx.ExecContext(ctx,
		`INSERT INTO orders (id, customer_id, total_cents) VALUES ($1, $2, $3)`,
		order.ID, order.CustomerID, order.TotalCents); err != nil {
		return Message{}, fmt.Errorf("insert order: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO outbox (id, aggregatetype, aggregateid, type, payload) VALUES ($1, $2, $3, $4, $5)`,
		msg.ID, msg.AggregateType, msg.AggregateID, msg.Type, msg.Payload); err != nil {
		return Message{}, fmt.Errorf("insert outbox: %w", err)
	}
	return msg, tx.Commit()
}

// Store is the relay's view of the outbox table.
type Store interface {
	FetchUnsent(ctx context.Context, limit int) ([]Message, error)
	MarkSent(ctx context.Context, id string) error
}

// Publisher returns only after the broker has acknowledged the message.
type Publisher interface {
	Publish(ctx context.Context, topic, key string, msg Message) error
}

// SQLStore reads and updates the outbox table.
type SQLStore struct{ DB *sql.DB }

func (s SQLStore) FetchUnsent(ctx context.Context, limit int) ([]Message, error) {
	rows, err := s.DB.QueryContext(ctx,
		`SELECT id, aggregatetype, aggregateid, type, payload FROM outbox
		  WHERE sent_at IS NULL ORDER BY created_at, id LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var msgs []Message
	for rows.Next() {
		var m Message
		if err := rows.Scan(&m.ID, &m.AggregateType, &m.AggregateID, &m.Type, &m.Payload); err != nil {
			return nil, err
		}
		msgs = append(msgs, m)
	}
	return msgs, rows.Err()
}

func (s SQLStore) MarkSent(ctx context.Context, id string) error {
	_, err := s.DB.ExecContext(ctx, `UPDATE outbox SET sent_at = now() WHERE id = $1`, id)
	return err
}

// RelayOnce publishes unsent messages in order, marking each sent after the broker acks it.
// A crash between the two leaves the row unsent, so the next pass publishes it again:
// at-least-once, never lost. It stops at the first failure so no message overtakes another.
func RelayOnce(ctx context.Context, store Store, pub Publisher, batchSize int) (int, error) {
	msgs, err := store.FetchUnsent(ctx, batchSize)
	if err != nil {
		return 0, err
	}
	for i, m := range msgs {
		if err := pub.Publish(ctx, m.Topic(), m.AggregateID, m); err != nil {
			return i, fmt.Errorf("publish %s: %w", m.ID, err)
		}
		if err := store.MarkSent(ctx, m.ID); err != nil {
			return i, fmt.Errorf("mark sent %s: %w", m.ID, err)
		}
	}
	return len(msgs), nil
}

// RunRelay polls until ctx is done. Run one relay per outbox to keep the order.
func RunRelay(ctx context.Context, store Store, pub Publisher, pollInterval time.Duration, batchSize int) error {
	for {
		n, err := RelayOnce(ctx, store, pub, batchSize)
		if err == nil && n == batchSize {
			continue // a full batch: there may be more right away
		}
		// On error the unsent rows stay in the outbox; the next pass retries them.
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(pollInterval):
		}
	}
}

// HandleOnce applies msg at most once per message id: the id and the effect commit together.
// It reports false for a copy whose id is already recorded (PostgreSQL's ON CONFLICT DO NOTHING
// inserts 0 rows).
func HandleOnce(ctx context.Context, db *sql.DB, msg Message, apply func(*sql.Tx, Message) error) (bool, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()

	res, err := tx.ExecContext(ctx,
		`INSERT INTO processed_messages (message_id) VALUES ($1) ON CONFLICT DO NOTHING`, msg.ID)
	if err != nil {
		return false, err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return false, err // n == 0: a duplicate, already applied
	}
	if err := apply(tx, msg); err != nil {
		return false, err
	}
	return true, tx.Commit()
}
