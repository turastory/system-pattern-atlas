package hexagonal

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func newUseCase() PlaceOrder {
	return PlaceOrder{
		Store:    NewMemoryStore(Product{SKU: "pen", Price: 300, Stock: 10}, Product{SKU: "lamp", Price: 4000, Stock: 1}),
		Payments: LimitPayments{Limit: 2000},
	}
}

func TestPlaceOnMemoryAdapters(t *testing.T) {
	cases := []struct {
		sku      string
		quantity int
		want     Result
	}{
		{"pen", 3, Result{Status: "placed", OrderID: 1, Total: 900}},
		{"pen", 0, rejected("invalid_quantity")},
		{"cup", 1, rejected("unknown_sku")},
		{"lamp", 2, rejected("out_of_stock")},
		{"pen", 10, rejected("payment_declined")},
		{"pen", 5, Result{Status: "placed", OrderID: 1, Total: 1500}},
	}
	for _, c := range cases {
		got, err := newUseCase().Place(context.Background(), c.sku, c.quantity)
		if err != nil || got != c.want {
			t.Errorf("%s x%d: got %+v %v, want %+v", c.sku, c.quantity, got, err, c.want)
		}
	}
}

func TestDrivingAdaptersShareTheUseCase(t *testing.T) {
	uc := newUseCase()
	rec := httptest.NewRecorder()
	HTTPHandler(uc).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/orders", strings.NewReader(`{"sku":"pen","quantity":3}`)))
	if rec.Code != http.StatusCreated || strings.TrimSpace(rec.Body.String()) != `{"status":"placed","orderId":1,"total":900}` {
		t.Fatalf("http: %d %s", rec.Code, rec.Body.String())
	}
	out, err := RunCLI(context.Background(), uc, []string{"pen", "3"})
	if err != nil || out != `{"status":"placed","orderId":2,"total":900}` {
		t.Fatalf("cli: %s %v", out, err)
	}
}

func TestHTTPPaymentsFitsThePort(t *testing.T) {
	var charged []int
	pay := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct{ Amount int }
		_ = json.NewDecoder(r.Body).Decode(&body)
		charged = append(charged, body.Amount)
		if body.Amount > 2000 {
			w.WriteHeader(http.StatusPaymentRequired)
		}
	}))
	defer pay.Close()
	uc := newUseCase()
	uc.Payments = HTTPPayments{BaseURL: pay.URL, Client: pay.Client()}
	got, err := uc.Place(context.Background(), "lamp", 1)
	if err != nil || got != rejected("payment_declined") || len(charged) != 1 || charged[0] != 4000 {
		t.Fatalf("got %+v %v %v", got, err, charged)
	}
}
