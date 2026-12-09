package busydatabase

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"encoding/json"
	"errors"
	"io"
	"os"
	"sort"
	"testing"
)

// fixture.json is shared with orders.test.ts, which checks that SQLite's in-database query
// (top_orders_document) returns the same expected document.
type fixture struct {
	Customers [][]any `json:"customers"`
	Orders    [][]any `json:"orders"`
	LineItems [][]any `json:"lineItems"`
	Territory int64   `json:"territory"`
	Limit     int     `json:"limit"`
	Expected  string  `json:"expected"`
}

func loadFixture(t *testing.T) fixture {
	t.Helper()
	data, err := os.ReadFile("fixture.json")
	if err != nil {
		t.Fatal(err)
	}
	var f fixture
	if err := json.Unmarshal(data, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

func num(v any) int64 { return int64(v.(float64)) }

// joined does what top_orders_rows does in SQL: filter, sort, limit, join.
func (f fixture) joined() []Row {
	customers := map[int64][]any{}
	for _, c := range f.Customers {
		customers[num(c[0])] = c
	}
	var top [][]any
	for _, o := range f.Orders {
		if num(o[1]) == f.Territory {
			top = append(top, o)
		}
	}
	sort.Slice(top, func(i, j int) bool {
		if num(top[i][9]) != num(top[j][9]) {
			return num(top[i][9]) > num(top[j][9])
		}
		return num(top[i][0]) < num(top[j][0])
	})
	if len(top) > f.Limit {
		top = top[:f.Limit]
	}
	var rows []Row
	for _, o := range top {
		c := customers[num(o[2])]
		for _, li := range f.LineItems {
			if num(li[1]) != num(o[0]) {
				continue
			}
			rows = append(rows, Row{
				OrderID: num(o[0]), Status: num(o[3]),
				OrderDate: o[4].(string), DueDate: o[5].(string), ShipDate: o[6].(string),
				SubtotalCents: num(o[7]), TaxCents: num(o[8]), TotalCents: num(o[9]),
				AccountNumber: c[1].(string), Title: c[2].(string), First: c[3].(string),
				Middle: c[4].(string), Last: c[5].(string), Suffix: c[6].(string),
				Quantity: num(li[3]), UnitPriceCents: num(li[4]), LineTotalCents: num(li[5]),
				ProductID: num(li[2]),
			})
		}
	}
	return rows
}

func TestMoneyMatchesSQLitePrintf(t *testing.T) {
	// Values checked against SQLite's printf in orders.test.ts.
	cases := map[int64]string{0: "$0.00", 5: "$0.05", 99: "$0.99", 100: "$1.00", 123456: "$1,234.56",
		100000000: "$1,000,000.00", 987654321: "$9,876,543.21"}
	for cents, want := range cases {
		if got := Money(cents); got != want {
			t.Errorf("Money(%d) = %q, want %q", cents, got, want)
		}
	}
}

func TestFormatOrdersMatchesTheDatabaseDocument(t *testing.T) {
	f := loadFixture(t)
	got, err := FormatOrders(f.joined())
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != f.Expected {
		t.Fatalf("document differs\n got: %s\nwant: %s", got, f.Expected)
	}
	empty, _ := FormatOrders(nil)
	if string(empty) != "[]" {
		t.Fatalf("empty = %s", empty)
	}
}

func TestTopOrdersScansEveryColumn(t *testing.T) {
	f := loadFixture(t)
	want := f.joined()
	db := sql.OpenDB(fakeDriver{rows: want})
	defer db.Close()
	got, err := TopOrders(context.Background(), db, f.Territory, int64(f.Limit))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != len(want) {
		t.Fatalf("rows = %d, want %d", len(got), len(want))
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("row %d = %+v, want %+v", i, got[i], want[i])
		}
	}
}

// fakeDriver answers TopOrdersRows with fixed rows.
type fakeDriver struct{ rows []Row }

func (d fakeDriver) Connect(context.Context) (driver.Conn, error) { return fakeConn(d), nil }
func (d fakeDriver) Driver() driver.Driver                        { return d }
func (d fakeDriver) Open(string) (driver.Conn, error)             { return fakeConn(d), nil }

type fakeConn fakeDriver

func (c fakeConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c fakeConn) Close() error                        { return nil }
func (c fakeConn) Begin() (driver.Tx, error)           { return nil, errors.New("not used") }

func (c fakeConn) QueryContext(_ context.Context, query string, _ []driver.NamedValue) (driver.Rows, error) {
	if query != TopOrdersRows {
		return nil, errors.New("unexpected query")
	}
	return &fakeRows{rows: c.rows}, nil
}

type fakeRows struct {
	rows []Row
	next int
}

func (r *fakeRows) Columns() []string { return make([]string, 18) }
func (r *fakeRows) Close() error      { return nil }
func (r *fakeRows) Next(dest []driver.Value) error {
	if r.next == len(r.rows) {
		return io.EOF
	}
	x := r.rows[r.next]
	r.next++
	copy(dest, []driver.Value{x.OrderID, x.Status, x.OrderDate, x.DueDate, x.ShipDate,
		x.SubtotalCents, x.TaxCents, x.TotalCents, x.AccountNumber, x.Title, x.First, x.Middle,
		x.Last, x.Suffix, x.Quantity, x.UnitPriceCents, x.LineTotalCents, x.ProductID})
	return nil
}
