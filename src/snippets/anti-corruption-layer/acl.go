// Package anticorruptionlayer puts a translation layer in front of a legacy order API. The
// legacy record uses status codes, dollars as a float, one "FAMILY, GIVEN" name field and
// "YYYYMMDD" dates. The service's code sees only Order; this package is the one place that
// reads the legacy fields.
package anticorruptionlayer

import (
	"context"
	"fmt"
	"math"
	"regexp"
	"strings"
)

// LegacyOrder is an order as the legacy order system returns it.
type LegacyOrder struct {
	OrdNo  string  `json:"ORD_NO"`
	OrdSt  string  `json:"ORD_ST"`  // "01" placed, "02" paid, "05" shipped, "09" cancelled
	Amt    float64 `json:"AMT"`     // dollars as a float, such as 19.99
	CustNm string  `json:"CUST_NM"` // "FAMILY, GIVEN"
	OrdDt  string  `json:"ORD_DT"`  // "YYYYMMDD"
}

// Status is an order status in the service's own model.
type Status string

const (
	Placed    Status = "placed"
	Paid      Status = "paid"
	Shipped   Status = "shipped"
	Cancelled Status = "cancelled"
)

// Order is the order in the service's own model.
type Order struct {
	ID         string
	Status     Status
	TotalCents int64
	GivenName  string
	FamilyName string
	PlacedOn   string // "YYYY-MM-DD"
}

var fromLegacyStatus = map[string]Status{"01": Placed, "02": Paid, "05": Shipped, "09": Cancelled}

var datePattern = regexp.MustCompile(`^(\d{4})(\d{2})(\d{2})$`)

// CentsFromDollars turns dollars as a float into whole cents. 19.99*100 is 1998.9999999999998
// in float64, so truncating with int64() loses a cent; rounding does not.
func CentsFromDollars(dollars float64) (int64, error) {
	if math.IsNaN(dollars) || math.IsInf(dollars, 0) || dollars < 0 {
		return 0, fmt.Errorf("bad amount %v", dollars)
	}
	return int64(math.Round(dollars * 100)), nil
}

// ToOrder translates a legacy record. Unknown codes and formats fail here.
func ToOrder(l LegacyOrder) (Order, error) {
	status, ok := fromLegacyStatus[l.OrdSt]
	if !ok {
		return Order{}, fmt.Errorf("unknown legacy status %q", l.OrdSt)
	}
	family, given, ok := strings.Cut(l.CustNm, ", ")
	if !ok || family == "" || given == "" {
		return Order{}, fmt.Errorf("bad customer name %q", l.CustNm)
	}
	date := datePattern.FindStringSubmatch(l.OrdDt)
	if date == nil {
		return Order{}, fmt.Errorf("bad order date %q", l.OrdDt)
	}
	cents, err := CentsFromDollars(l.Amt)
	if err != nil {
		return Order{}, err
	}
	return Order{
		ID:         l.OrdNo,
		Status:     status,
		TotalCents: cents,
		GivenName:  given,
		FamilyName: family,
		PlacedOn:   date[1] + "-" + date[2] + "-" + date[3],
	}, nil
}

// LegacyAPI is the legacy system's client as it is; the layer calls it unchanged.
type LegacyAPI interface {
	GetOrder(ctx context.Context, ordNo string) (LegacyOrder, error)
}

// Orders is the service's port to orders, backed by the legacy API through the layer.
type Orders struct{ API LegacyAPI }

// Get fetches one order in the service's model.
func (o Orders) Get(ctx context.Context, id string) (Order, error) {
	l, err := o.API.GetOrder(ctx, id)
	if err != nil {
		return Order{}, fmt.Errorf("legacy order %s: %w", id, err)
	}
	return ToOrder(l)
}
