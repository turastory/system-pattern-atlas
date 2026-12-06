// Package batching gathers rows written by many goroutines and sends them to the database as
// one multi-row INSERT, the way a Kafka producer gathers records with batch.size and linger.ms.
// A batch goes out when it holds MaxRows rows or MaxWait after its first row, whichever comes
// first. Every Add in the batch gets the batch's error: one bad row fails the statement, and
// with it every row in the same INSERT.
package batching

import (
	"context"
	"fmt"
	"strings"
	"time"
)

// Exec runs one statement with positional arguments ($1, $2...), e.g. pgx's Conn.Exec.
type Exec func(ctx context.Context, sql string, args ...any) error

// Writer batches rows for one table. Create it with NewWriter and stop it with Close.
type Writer struct {
	table   string
	columns []string
	maxRows int
	maxWait time.Duration
	exec    Exec
	adds    chan add
	done    chan struct{}
}

type add struct {
	row    []any
	result chan error
}

// NewWriter starts a writer. maxRows must be at least 1, and maxRows * len(columns) must stay
// within the driver's limit on parameters per statement.
func NewWriter(table string, columns []string, maxRows int, maxWait time.Duration, exec Exec) *Writer {
	w := &Writer{
		table: table, columns: columns, maxRows: maxRows, maxWait: maxWait, exec: exec,
		adds: make(chan add), done: make(chan struct{}),
	}
	go w.loop()
	return w
}

// Add queues one row and returns when the batch holding it has been written.
func (w *Writer) Add(ctx context.Context, row ...any) error {
	if len(row) != len(w.columns) {
		return fmt.Errorf("batching: %d values for %d columns", len(row), len(w.columns))
	}
	a := add{row: row, result: make(chan error, 1)}
	select {
	case w.adds <- a:
	case <-ctx.Done():
		return ctx.Err()
	}
	select {
	case err := <-a.result:
		return err
	case <-ctx.Done():
		return ctx.Err() // the row may still be written with its batch
	}
}

// Close writes what is queued and stops the writer.
func (w *Writer) Close() {
	close(w.adds)
	<-w.done
}

func (w *Writer) loop() {
	defer close(w.done)
	var batch []add
	var timer <-chan time.Time
	flush := func() {
		if len(batch) == 0 {
			return
		}
		args := make([]any, 0, len(batch)*len(w.columns))
		for _, a := range batch {
			args = append(args, a.row...)
		}
		err := w.exec(context.Background(), InsertSQL(w.table, w.columns, len(batch)), args...)
		for _, a := range batch {
			a.result <- err
		}
		batch, timer = nil, nil
	}
	for {
		select {
		case a, ok := <-w.adds:
			if !ok {
				flush()
				return
			}
			batch = append(batch, a)
			if len(batch) == 1 {
				timer = time.After(w.maxWait)
			}
			if len(batch) >= w.maxRows {
				flush()
			}
		case <-timer:
			flush()
		}
	}
}

// InsertSQL builds "INSERT INTO t (a, b) VALUES ($1, $2), ($3, $4)" for rows rows.
func InsertSQL(table string, columns []string, rows int) string {
	var b strings.Builder
	fmt.Fprintf(&b, "INSERT INTO %s (%s) VALUES ", table, strings.Join(columns, ", "))
	n := 1
	for r := range rows {
		if r > 0 {
			b.WriteString(", ")
		}
		b.WriteByte('(')
		for c := range columns {
			if c > 0 {
				b.WriteString(", ")
			}
			fmt.Fprintf(&b, "$%d", n)
			n++
		}
		b.WriteByte(')')
	}
	return b.String()
}
