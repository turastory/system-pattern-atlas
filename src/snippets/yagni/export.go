// Package yagni is the monthly export as it stands after the change that actually came. It
// writes CSV, the only format anyone uses, and takes rows one at a time because a month stopped
// fitting in memory. There is no format registry, options type or field list for formats nobody
// asked for; when a second format arrives, it gets its own function and a switch in the caller.
package yagni

import (
	"encoding/csv"
	"fmt"
	"io"
)

// Order is one row of the export.
type Order struct {
	ID          string
	Customer    string
	AmountCents int64
}

// Rows hands out orders one at a time until yield returns false.
type Rows func(yield func(Order) bool)

// SliceRows hands out the orders of a slice.
func SliceRows(orders []Order) Rows {
	return func(yield func(Order) bool) {
		for _, o := range orders {
			if !yield(o) {
				return
			}
		}
	}
}

// WriteCSV writes a header and one row per order as each order arrives.
func WriteCSV(w io.Writer, rows Rows) error {
	out := csv.NewWriter(w)
	if err := out.Write([]string{"id", "customer", "amount"}); err != nil {
		return err
	}
	var err error
	rows(func(o Order) bool {
		amount := fmt.Sprintf("%d.%02d", o.AmountCents/100, o.AmountCents%100)
		err = out.Write([]string{o.ID, o.Customer, amount})
		return err == nil
	})
	if err != nil {
		return err
	}
	out.Flush()
	return out.Error()
}
