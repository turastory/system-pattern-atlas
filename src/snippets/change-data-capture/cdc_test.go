package cdc

import (
	"reflect"
	"testing"
)

func change(op string, id int64, pos int64, after *ProductRow) *ChangeEvent {
	return &ChangeEvent{Op: op, After: after, Source: MySQLSource{File: "mysql-bin.000003", Pos: pos}}
}

func TestParseValue(t *testing.T) {
	event, err := ParseValue([]byte(`{"op":"u","before":{"id":1,"name":"pen","price":10},` +
		`"after":{"id":1,"name":"pen","price":12},` +
		`"source":{"file":"mysql-bin.000003","pos":1000,"row":0},"ts_ms":1}`))
	if err != nil || event.Op != "u" || event.After.Price != 12 || event.Source.Pos != 1000 {
		t.Fatalf("got %+v, %v", event, err)
	}
	if tombstone, err := ParseValue(nil); tombstone != nil || err != nil {
		t.Fatalf("tombstone: got %+v, %v", tombstone, err)
	}
}

func TestComparePosition(t *testing.T) {
	a := MySQLSource{File: "mysql-bin.000003", Pos: 900}
	b := MySQLSource{File: "mysql-bin.000004", Pos: 4}
	if ComparePosition(a, b) != -1 || ComparePosition(b, a) != 1 || ComparePosition(a, a) != 0 {
		t.Fatal("file order")
	}
	if ComparePosition(MySQLSource{Pos: 1000, Row: 2}, MySQLSource{Pos: 1000, Row: 1}) != 1 {
		t.Fatal("row order")
	}
}

func TestReplicaFromSnapshotAndStream(t *testing.T) {
	r := NewReplica()
	r.Apply(Key{1}, change("r", 1, 900, &ProductRow{1, "pen", 10}))
	r.Apply(Key{2}, change("r", 2, 900, &ProductRow{2, "cup", 20}))
	r.Apply(Key{1}, change("u", 1, 1000, &ProductRow{1, "pen", 12}))
	r.Apply(Key{4}, change("c", 4, 1100, &ProductRow{4, "desk", 40}))
	want := []ProductRow{{1, "pen", 12}, {2, "cup", 20}, {4, "desk", 40}}
	if got := r.All(); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestReplicaSkipsReplays(t *testing.T) {
	r := NewReplica()
	update := change("u", 1, 1000, &ProductRow{1, "pen", 12})
	r.Apply(Key{1}, update)
	r.Apply(Key{1}, change("u", 1, 1400, &ProductRow{1, "pen", 15}))
	if got := r.Apply(Key{1}, update); got != Duplicate {
		t.Fatalf("got %s, want duplicate", got)
	}
	if row, _ := r.Get(1); row.Price != 15 {
		t.Fatalf("price %d, want 15", row.Price)
	}
}

func TestReplicaStreamedEventAtSnapshotPosition(t *testing.T) {
	r := NewReplica()
	r.Apply(Key{1}, change("r", 1, 900, &ProductRow{1, "pen", 10}))
	if got := r.Apply(Key{1}, change("u", 1, 900, &ProductRow{1, "pen", 11})); got != Upserted {
		t.Fatalf("got %s, want upserted", got)
	}
	if got := r.Apply(Key{1}, change("r", 1, 900, &ProductRow{1, "pen", 10})); got != Duplicate {
		t.Fatalf("got %s, want duplicate", got)
	}
}

func TestReplicaDeleteAndTombstone(t *testing.T) {
	r := NewReplica()
	update := change("u", 3, 1000, &ProductRow{3, "lamp", 31})
	r.Apply(Key{3}, update)
	if got := r.Apply(Key{3}, change("d", 3, 1200, nil)); got != Deleted {
		t.Fatalf("got %s, want deleted", got)
	}
	if got := r.Apply(Key{3}, nil); got != Tombstone {
		t.Fatalf("got %s, want tombstone", got)
	}
	if got := r.Apply(Key{3}, update); got != Duplicate {
		t.Fatalf("got %s, want duplicate", got)
	}
	if _, ok := r.Get(3); ok {
		t.Fatal("row 3 came back")
	}
}
