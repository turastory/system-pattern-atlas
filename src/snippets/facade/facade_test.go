package facade

import (
	"errors"
	"fmt"
	"reflect"
	"testing"
)

var (
	errDeclined = errors.New("card declined")
	errCarrier  = errors.New("carrier refused")
)

// fakes implements all four subsystems in memory and logs every call.
type fakes struct {
	log      []string
	stock    int
	charged  map[string]int64
	declined bool
	down     bool
}

func newFakes() *fakes { return &fakes{stock: 3, charged: map[string]int64{}} }

func (f *fakes) Reserve(_ string, qty int) (string, error) {
	f.log = append(f.log, "reserve")
	f.stock -= qty
	return "hold-1", nil
}
func (f *fakes) Release(string)                    { f.log = append(f.log, "release"); f.stock = 3 }
func (f *fakes) WeightGrams(_ string, qty int) int { return 350 * qty }
func (f *fakes) Quote(_ string, qty int, _ string) (int64, error) {
	f.log = append(f.log, "quote")
	return 1200 * int64(qty), nil
}
func (f *fakes) Charge(_ string, cents int64) (string, error) {
	f.log = append(f.log, "charge")
	if f.declined {
		return "", errDeclined
	}
	f.charged["pay-1"] = cents
	return "pay-1", nil
}
func (f *fakes) Refund(id string) error {
	f.log = append(f.log, "refund")
	delete(f.charged, id)
	return nil
}
func (f *fakes) Book(p Parcel) (string, error) {
	f.log = append(f.log, "book")
	if f.down {
		return "", errCarrier
	}
	return fmt.Sprintf("track-%d", p.WeightGrams), nil
}

func facadeOver(f *fakes) OrderFacade {
	return OrderFacade{Inventory: f, Pricing: f, Payment: f, Shipping: f}
}

func TestPlaceOrderCallsSubsystemsInOrder(t *testing.T) {
	f := newFakes()
	tracking, err := facadeOver(f).PlaceOrder(Request{Customer: "ann", SKU: "mug", Qty: 2, Address: "1 Main St"})
	if err != nil || tracking != "track-700" {
		t.Fatalf("tracking=%q err=%v", tracking, err)
	}
	if want := []string{"reserve", "quote", "charge", "book"}; !reflect.DeepEqual(f.log, want) {
		t.Fatalf("log = %v, want %v", f.log, want)
	}
}

func TestPlaceOrderUndoesEarlierSteps(t *testing.T) {
	for _, tc := range []struct {
		name    string
		setup   func(*fakes)
		wantErr error
		wantLog []string
	}{
		{"declined", func(f *fakes) { f.declined = true }, errDeclined,
			[]string{"reserve", "quote", "charge", "release"}},
		{"carrier down", func(f *fakes) { f.down = true }, errCarrier,
			[]string{"reserve", "quote", "charge", "book", "refund", "release"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFakes()
			tc.setup(f)
			_, err := facadeOver(f).PlaceOrder(Request{Customer: "bo", SKU: "mug", Qty: 1, Address: "x"})
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("err = %v, want %v", err, tc.wantErr)
			}
			if !reflect.DeepEqual(f.log, tc.wantLog) {
				t.Fatalf("log = %v, want %v", f.log, tc.wantLog)
			}
			if f.stock != 3 || len(f.charged) != 0 {
				t.Fatalf("stock=%d charged=%v", f.stock, f.charged)
			}
		})
	}
}
