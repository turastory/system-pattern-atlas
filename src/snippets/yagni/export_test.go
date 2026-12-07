package yagni

import (
	"errors"
	"strings"
	"testing"
)

func TestWriteCSV(t *testing.T) {
	var b strings.Builder
	rows := SliceRows([]Order{{ID: "o-1", Customer: "Kim", AmountCents: 1250}, {ID: "o-2", Customer: "Lee, J", AmountCents: 7}})
	if err := WriteCSV(&b, rows); err != nil {
		t.Fatal(err)
	}
	if want := "id,customer,amount\no-1,Kim,12.50\no-2,\"Lee, J\",0.07\n"; b.String() != want {
		t.Fatalf("got %q, want %q", b.String(), want)
	}
}

type failAfter struct{ left int }

func (f *failAfter) Write(p []byte) (int, error) {
	if f.left == 0 {
		return 0, errors.New("disk full")
	}
	f.left--
	return len(p), nil
}

// TestWriteCSVStopsReadingOnError checks that a write error stops the row source.
func TestWriteCSVStopsReadingOnError(t *testing.T) {
	read := 0
	rows := func(yield func(Order) bool) {
		for i := 0; i < 10_000; i++ {
			read++
			if !yield(Order{ID: "o", Customer: strings.Repeat("x", 1024), AmountCents: 1}) {
				return
			}
		}
	}
	if err := WriteCSV(&failAfter{left: 0}, rows); err == nil {
		t.Fatal("expected the write error")
	}
	if read == 10_000 {
		t.Fatal("kept reading after the writer failed")
	}
}
