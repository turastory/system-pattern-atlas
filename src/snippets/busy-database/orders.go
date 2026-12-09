// Package busydatabase keeps formatting out of the database: SQL picks the 20 most valuable orders
// of a territory and joins their customer and line items, and Go turns the plain rows into the
// JSON document. The document is byte for byte the one busy-database.sql builds in SQLite with
// printf and json_object (orders_test.go checks it against fixture.json).
package busydatabase

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"strconv"
	"strings"
)

// TopOrdersRows is the top_orders_rows query of busy-database.sql (SQLite placeholders).
const TopOrdersRows = `SELECT
  o.id, o.status, o.order_date, o.due_date, o.ship_date,
  o.subtotal_cents, o.tax_cents, o.total_cents,
  c.account_number, c.title, c.first_name, c.middle_name, c.last_name, c.suffix,
  li.quantity, li.unit_price_cents, li.line_total_cents, li.product_id
FROM (
  SELECT * FROM orders WHERE territory = ?1 ORDER BY total_cents DESC, id LIMIT ?2
) o
JOIN customers c ON c.id = o.customer_id
JOIN line_items li ON li.order_id = o.id
ORDER BY o.total_cents DESC, o.id, li.id`

// Row is one line item with its order and customer, as the query returns it.
type Row struct {
	OrderID                                  int64
	Status                                   int64
	OrderDate, DueDate, ShipDate             string
	SubtotalCents, TaxCents, TotalCents      int64
	AccountNumber                            string
	Title, First, Middle, Last, Suffix       string
	Quantity, UnitPriceCents, LineTotalCents int64
	ProductID                                int64
}

// TopOrders runs the query; the database does the set work (filter, sort, limit, join) only.
func TopOrders(ctx context.Context, db *sql.DB, territory, limit int64) ([]Row, error) {
	rows, err := db.QueryContext(ctx, TopOrdersRows, territory, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Row
	for rows.Next() {
		var r Row
		if err := rows.Scan(&r.OrderID, &r.Status, &r.OrderDate, &r.DueDate, &r.ShipDate,
			&r.SubtotalCents, &r.TaxCents, &r.TotalCents, &r.AccountNumber,
			&r.Title, &r.First, &r.Middle, &r.Last, &r.Suffix,
			&r.Quantity, &r.UnitPriceCents, &r.LineTotalCents, &r.ProductID); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// Money writes 123456 cents as "$1,234.56", like SQLite's printf('%,d.%02d').
func Money(cents int64) string {
	whole := strconv.FormatInt(cents/100, 10)
	var b strings.Builder
	b.WriteByte('$')
	for i, digit := range whole {
		if i > 0 && (len(whole)-i)%3 == 0 {
			b.WriteByte(',')
		}
		b.WriteRune(digit)
	}
	b.WriteString("." + strconv.FormatInt(cents%100+100, 10)[1:])
	return b.String()
}

// FullName joins the name parts, removes double spaces once, trims and upper-cases, as the SQL does.
func FullName(r Row) string {
	joined := strings.Join([]string{r.Title, r.First, r.Middle, r.Last, r.Suffix}, " ")
	return strings.ToUpper(strings.TrimSpace(strings.ReplaceAll(joined, "  ", " ")))
}

type customer struct {
	AccountNumber string `json:"accountNumber"`
	FullName      string `json:"fullName"`
}

type lineItem struct {
	Quantity               int64  `json:"quantity"`
	UnitPrice              string `json:"unitPrice"`
	LineTotal              string `json:"lineTotal"`
	ProductID              int64  `json:"productId"`
	InventoryCheckRequired string `json:"inventoryCheckRequired"`
}

type order struct {
	OrderNumber    string     `json:"orderNumber"`
	Status         int64      `json:"status"`
	ShipDate       string     `json:"shipDate"`
	OrderDateYear  int        `json:"orderDateYear"`
	OrderDateMonth int        `json:"orderDateMonth"`
	DueDate        string     `json:"dueDate"`
	SubTotal       string     `json:"subTotal"`
	TaxAmt         string     `json:"taxAmt"`
	TotalDue       string     `json:"totalDue"`
	ReviewRequired string     `json:"reviewRequired"`
	Customer       customer   `json:"customer"`
	LineItems      []lineItem `json:"lineItems"`
}

func yesNo(ok bool) string {
	if ok {
		return "Y"
	}
	return "N"
}

// FormatOrders builds the document from rows ordered by order, one row per line item.
func FormatOrders(rows []Row) ([]byte, error) {
	orders := []*order{}
	var current *order
	var lastID int64
	for _, r := range rows {
		if current == nil || r.OrderID != lastID {
			lastID = r.OrderID
			year, _ := strconv.Atoi(r.OrderDate[0:4])
			month, _ := strconv.Atoi(r.OrderDate[5:7])
			current = &order{
				OrderNumber: orderNumber(r.OrderID), Status: r.Status, ShipDate: r.ShipDate,
				OrderDateYear: year, OrderDateMonth: month, DueDate: r.DueDate,
				SubTotal: Money(r.SubtotalCents), TaxAmt: Money(r.TaxCents), TotalDue: Money(r.TotalCents),
				ReviewRequired: yesNo(r.TotalCents > 500000),
				Customer:       customer{AccountNumber: r.AccountNumber, FullName: FullName(r)},
				LineItems:      []lineItem{},
			}
			orders = append(orders, current)
		}
		current.LineItems = append(current.LineItems, lineItem{
			Quantity: r.Quantity, UnitPrice: Money(r.UnitPriceCents), LineTotal: Money(r.LineTotalCents),
			ProductID:              r.ProductID,
			InventoryCheckRequired: yesNo(r.ProductID >= 710 && r.ProductID <= 720 && r.Quantity >= 5),
		})
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false) // SQLite's json_object does not escape <, > or &.
	if err := enc.Encode(orders); err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(buf.Bytes(), []byte("\n")), nil
}

func orderNumber(id int64) string {
	s := strconv.FormatInt(id, 10)
	if len(s) < 6 {
		s = strings.Repeat("0", 6-len(s)) + s
	}
	return "SO" + s
}
