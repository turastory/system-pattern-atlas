// Package keyset pages through events newest first by remembering the last row shown.
//
// Page asks for the rows after the cursor with a row value comparison:
// WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3.
// id breaks ties between events with the same created_at, and an index on (created_at, id)
// lets PostgreSQL start right after the cursor instead of reading and discarding the rows
// before it, as LIMIT/OFFSET does. The cursor goes to the client as an opaque string.
package keyset

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
)

// Querier runs a query; *sql.DB, *sql.Conn and *sql.Tx satisfy it.
type Querier interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
}

type Event struct {
	ID int64
	// CreatedAt is kept as the database prints it, so the cursor keeps every digit.
	CreatedAt string
	Title     string
}

type cursor struct {
	CreatedAt string
	ID        int64
}

// EncodeCursor turns the last event of a page into the string the client sends back.
func EncodeCursor(e Event) string {
	b, _ := json.Marshal([]any{e.CreatedAt, e.ID})
	return base64.RawURLEncoding.EncodeToString(b)
}

func decodeCursor(s string) (cursor, error) {
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return cursor{}, fmt.Errorf("invalid cursor: %w", err)
	}
	var parts []json.RawMessage
	var c cursor
	if json.Unmarshal(b, &parts) != nil || len(parts) != 2 ||
		json.Unmarshal(parts[0], &c.CreatedAt) != nil || json.Unmarshal(parts[1], &c.ID) != nil {
		return cursor{}, errors.New("invalid cursor")
	}
	return c, nil
}

const (
	columns = "SELECT id, created_at::text AS created_at_text, title FROM events"
	order   = "ORDER BY created_at DESC, id DESC"
)

// Page returns up to size events after the cursor (the first page when after is empty) and the
// cursor for the next page, empty on the last page.
func Page(ctx context.Context, db Querier, size int, after string) ([]Event, string, error) {
	var rows *sql.Rows
	var err error
	if after == "" {
		rows, err = db.QueryContext(ctx, columns+" "+order+" LIMIT $1", size)
	} else {
		c, cerr := decodeCursor(after)
		if cerr != nil {
			return nil, "", cerr
		}
		rows, err = db.QueryContext(ctx,
			columns+" WHERE (created_at, id) < ($1::timestamptz, $2) "+order+" LIMIT $3",
			c.CreatedAt, c.ID, size)
	}
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	var events []Event
	for rows.Next() {
		var e Event
		if err := rows.Scan(&e.ID, &e.CreatedAt, &e.Title); err != nil {
			return nil, "", err
		}
		events = append(events, e)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}
	next := ""
	if len(events) == size {
		next = EncodeCursor(events[len(events)-1])
	}
	return events, next, nil
}
