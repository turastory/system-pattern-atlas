// Package cdc keeps a replica of the inventory.products table from the change events that the
// Debezium MySQL connector in debezium-mysql-connector.json writes to shop.inventory.products.
//
// Delivery is at-least-once: after a crash the connector resumes from the last offset Kafka
// Connect recorded and sends some events again. The replica skips an event whose binlog position
// is not past the one it already applied for that row. Snapshot reads (op "r") all carry the
// position the snapshot started from, so a streamed event at that same position still applies.
// The same rules as cdc.ts in this folder.
package cdc

import (
	"encoding/json"
	"sort"
)

type ProductRow struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Price int    `json:"price"`
}

// MySQLSource is Debezium's source block for MySQL, reduced to what ordering needs.
type MySQLSource struct {
	File string `json:"file"` // binlog file, e.g. mysql-bin.000003
	Pos  int64  `json:"pos"`  // position of the event in that file
	Row  int    `json:"row"`  // row within the binlog event
}

// ChangeEvent is the payload of a Debezium change event (under "payload" with JsonConverter's
// default schemas.enable=true). Op is c, u, d or r (snapshot read).
type ChangeEvent struct {
	Op     string      `json:"op"`
	Before *ProductRow `json:"before"`
	After  *ProductRow `json:"after"`
	Source MySQLSource `json:"source"`
	TsMs   int64       `json:"ts_ms"`
}

// Key is the record key: the primary key.
type Key struct {
	ID int64 `json:"id"`
}

// ParseValue decodes a record value; a nil or empty value is the tombstone after a delete.
func ParseValue(value []byte) (*ChangeEvent, error) {
	if len(value) == 0 || string(value) == "null" {
		return nil, nil
	}
	var event ChangeEvent
	if err := json.Unmarshal(value, &event); err != nil {
		return nil, err
	}
	return &event, nil
}

// ComparePosition orders two positions in one MySQL server's binlog: file name (zero-padded
// suffix), then position, then row. After a failover to another server, compare GTIDs instead.
func ComparePosition(left, right MySQLSource) int {
	switch {
	case left.File != right.File:
		if left.File < right.File {
			return -1
		}
		return 1
	case left.Pos != right.Pos:
		if left.Pos < right.Pos {
			return -1
		}
		return 1
	case left.Row != right.Row:
		if left.Row < right.Row {
			return -1
		}
		return 1
	}
	return 0
}

type Result string

const (
	Upserted  Result = "upserted"
	Deleted   Result = "deleted"
	Duplicate Result = "duplicate"
	Tombstone Result = "tombstone"
)

type applied struct {
	source   MySQLSource
	snapshot bool
}

// Replica is the table rebuilt from change events. Deleted rows keep their last position, so a
// replayed older event can't bring a row back.
type Replica struct {
	rows    map[int64]ProductRow
	applied map[int64]applied
}

func NewReplica() *Replica {
	return &Replica{rows: map[int64]ProductRow{}, applied: map[int64]applied{}}
}

// Apply applies one record. event is nil for a tombstone.
func (r *Replica) Apply(key Key, event *ChangeEvent) Result {
	if event == nil {
		return Tombstone // the delete event already removed the row
	}
	if last, ok := r.applied[key.ID]; ok {
		order := ComparePosition(event.Source, last.source)
		// At an equal position only a streamed event over a snapshot read is new.
		streamedOverSnapshot := last.snapshot && event.Op != "r"
		if order < 0 || (order == 0 && !streamedOverSnapshot) {
			return Duplicate
		}
	}
	r.applied[key.ID] = applied{source: event.Source, snapshot: event.Op == "r"}
	if event.Op == "d" {
		delete(r.rows, key.ID)
		return Deleted
	}
	if event.After != nil {
		r.rows[key.ID] = *event.After
	}
	return Upserted
}

// Get returns the row and whether it exists.
func (r *Replica) Get(id int64) (ProductRow, bool) {
	row, ok := r.rows[id]
	return row, ok
}

// All returns the rows in primary key order.
func (r *Replica) All() []ProductRow {
	rows := make([]ProductRow, 0, len(r.rows))
	for _, row := range r.rows {
		rows = append(rows, row)
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].ID < rows[j].ID })
	return rows
}
