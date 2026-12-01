package dualwrite

import (
	"context"
	"errors"
	"testing"
)

type fakeDB struct {
	price    int
	version  int64
	failNext bool
}

func (f *fakeDB) UpdatePrice(_ context.Context, _ int64, price int) (int64, error) {
	if f.failNext {
		f.failNext = false
		return 0, errors.New("deadlock: rolled back")
	}
	f.price = price
	f.version++
	return f.version, nil
}

// heldIndex records index writes so the test can apply them in another order.
type heldIndex struct {
	target *MemoryIndex
	held   []func() error
}

func (h *heldIndex) Put(ctx context.Context, doc ProductDoc, v int64) error {
	h.held = append(h.held, func() error { return h.target.Put(ctx, doc, v) })
	return nil
}

func (h *heldIndex) Delete(ctx context.Context, id int64, v int64) error {
	h.held = append(h.held, func() error { return h.target.Delete(ctx, id, v) })
	return nil
}

type failingIndex struct{}

func (failingIndex) Put(context.Context, ProductDoc, int64) error {
	return errors.New("process killed")
}
func (failingIndex) Delete(context.Context, int64, int64) error { return errors.New("process killed") }

func TestAcceptsExternalVersion(t *testing.T) {
	cases := []struct {
		stored    int64
		hasStored bool
		incoming  int64
		want      bool
	}{{0, false, 0, true}, {2, true, 3, true}, {3, true, 3, false}, {3, true, 2, false}}
	for _, c := range cases {
		if got := AcceptsExternalVersion(c.stored, c.hasStored, c.incoming); got != c.want {
			t.Errorf("AcceptsExternalVersion(%v) = %v, want %v", c, got, c.want)
		}
	}
}

func TestDualWriteReorderKeepsOlderPrice(t *testing.T) {
	ctx := context.Background()
	db := &fakeDB{price: 90, version: 1}
	index := NewMemoryIndex()
	held := &heldIndex{target: index}
	_ = UpdatePriceDualWrite(ctx, db, held, 42, 100) // A commits first
	_ = UpdatePriceDualWrite(ctx, db, held, 42, 120) // then B
	_ = held.held[1]()                               // B's index write lands first
	_ = held.held[0]()
	doc, _ := index.Get(42)
	if db.price != 120 || doc.Price != 100 {
		t.Fatalf("db=%d index=%d, want db=120 index=100", db.price, doc.Price)
	}
}

func TestDualWriteCrashLeavesIndexBehind(t *testing.T) {
	ctx := context.Background()
	db := &fakeDB{price: 90, version: 1}
	index := NewMemoryIndex()
	_ = UpdatePriceDualWrite(ctx, db, index, 42, 100)
	if err := UpdatePriceDualWrite(ctx, db, failingIndex{}, 42, 120); err == nil {
		t.Fatal("want the index error")
	}
	doc, _ := index.Get(42)
	if db.price != 120 || doc.Price != 100 {
		t.Fatalf("db=%d index=%d, want db=120 index=100", db.price, doc.Price)
	}
}

func TestDualWriteRollbackWritesNothing(t *testing.T) {
	db := &fakeDB{price: 90, version: 1, failNext: true}
	index := NewMemoryIndex()
	if err := UpdatePriceDualWrite(context.Background(), db, index, 42, 120); err == nil {
		t.Fatal("want the rollback error")
	}
	if doc, _ := index.Get(42); doc != nil {
		t.Fatalf("index has %+v, want nothing", doc)
	}
}

func TestVersionedRejectsLateOlderWrite(t *testing.T) {
	ctx := context.Background()
	db := &fakeDB{price: 90, version: 1}
	index := NewMemoryIndex()
	held := &heldIndex{target: index}
	_ = UpdatePriceVersioned(ctx, db, held, 42, 100)
	_ = UpdatePriceVersioned(ctx, db, held, 42, 120)
	if err := held.held[1](); err != nil {
		t.Fatal(err)
	}
	if err := held.held[0](); !errors.Is(err, ErrVersionConflict) {
		t.Fatalf("got %v, want a version conflict", err)
	}
	doc, version := index.Get(42)
	if doc.Price != 120 || version != 3 {
		t.Fatalf("index=%d v%d, want 120 v3", doc.Price, version)
	}
}

func TestApplyChangeRecord(t *testing.T) {
	ctx := context.Background()
	index := NewMemoryIndex()
	first := ChangeRecord{Key: 42, Value: &ProductDoc{ID: 42, Price: 100}, Offset: 7}
	second := ChangeRecord{Key: 42, Value: &ProductDoc{ID: 42, Price: 120}, Offset: 9}
	for _, r := range []ChangeRecord{first, second, first} { // offset 7 redelivered
		if err := ApplyChangeRecord(ctx, index, r); err != nil {
			t.Fatal(err)
		}
	}
	if doc, v := index.Get(42); doc.Price != 120 || v != 9 {
		t.Fatalf("index=%d v%d, want 120 v9", doc.Price, v)
	}
	_ = ApplyChangeRecord(ctx, index, ChangeRecord{Key: 42, Offset: 11}) // tombstone
	_ = ApplyChangeRecord(ctx, index, second)                            // late older record
	if doc, _ := index.Get(42); doc != nil {
		t.Fatalf("index has %+v after the tombstone, want nothing", doc)
	}
}
