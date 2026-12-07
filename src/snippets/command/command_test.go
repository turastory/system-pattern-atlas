package command

import (
	"encoding/json"
	"errors"
	"reflect"
	"testing"
)

func seeded() *Catalog {
	cat := NewCatalog()
	cat.Prices["mug"], cat.Stock["mug"] = 1200, 10
	return cat
}

func TestUndoRedo(t *testing.T) {
	cat := seeded()
	h := NewHistory(cat)
	for _, c := range []Command{&SetPrice{SKU: "mug", Cents: 990}, &AdjustStock{SKU: "mug", Delta: -4}} {
		if err := h.Do(c); err != nil {
			t.Fatal(err)
		}
	}
	for more := true; more; {
		var err error
		if more, err = h.Undo(); err != nil {
			t.Fatal(err)
		}
	}
	if cat.Prices["mug"] != 1200 || cat.Stock["mug"] != 10 {
		t.Fatalf("undo: %d %d", cat.Prices["mug"], cat.Stock["mug"])
	}
	for more := true; more; {
		var err error
		if more, err = h.Redo(); err != nil {
			t.Fatal(err)
		}
	}
	if cat.Prices["mug"] != 990 || cat.Stock["mug"] != 6 {
		t.Fatalf("redo: %d %d", cat.Prices["mug"], cat.Stock["mug"])
	}
}

func TestEncodeDecode(t *testing.T) {
	raw, err := Encode("req-1", &SetPrice{SKU: "mug", Cents: 990})
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != `{"type":"set-price","id":"req-1","args":{"sku":"mug","cents":990}}` {
		t.Fatal(string(raw))
	}
	id, c, err := Decode(raw)
	if err != nil || id != "req-1" || !reflect.DeepEqual(c, &SetPrice{SKU: "mug", Cents: 990}) {
		t.Fatalf("%v %s %#v", err, id, c)
	}
}

type withCallback struct {
	SetPrice
	OnDone func() `json:"on_done"`
}

func TestFunctionFieldDoesNotSerialize(t *testing.T) {
	_, err := Encode("req-2", &withCallback{SetPrice: SetPrice{SKU: "mug"}, OnDone: func() {}})
	var unsupported *json.UnsupportedTypeError
	if !errors.As(err, &unsupported) {
		t.Fatalf("got %v", err)
	}
}

func TestRedeliveryAppliesOnce(t *testing.T) {
	cat := seeded()
	w := &Worker{Cat: cat}
	raw, _ := Encode("restock-1", &AdjustStock{SKU: "mug", Delta: 5})
	_ = w.Handle(raw)
	_ = w.Handle(raw)
	if w.Executed != 1 || cat.Stock["mug"] != 15 {
		t.Fatalf("executed %d stock %d", w.Executed, cat.Stock["mug"])
	}
}

func TestRetryGivesUp(t *testing.T) {
	w := &Worker{Cat: seeded()}
	raw, _ := Encode("price-404", &SetPrice{SKU: "nope", Cents: 1})
	attempts, err := Retry(w, raw, 3)
	if attempts != 3 || !errors.Is(err, ErrUnknownSKU) {
		t.Fatalf("attempts %d err %v", attempts, err)
	}
}
