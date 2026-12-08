package contracttesting

import (
	"os"
	"reflect"
	"testing"
)

func pact(t *testing.T) []byte {
	t.Helper()
	b, err := os.ReadFile("order-web-order-api.json") // the file order-web's Pact test wrote
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func v1() map[string]any {
	return map[string]any{"42": Order{ID: 42, TotalCents: 12_900, Currency: "KRW", Status: "paid", CreatedAt: "2026-12-01T09:00:00Z"}}
}

func TestReleaseV1HonoursTheContract(t *testing.T) {
	got, err := ReplayPact(OrderHandler(v1()), pact(t))
	if err != nil || len(got) != 0 {
		t.Fatalf("mismatches = %v, %v", got, err)
	}
}

func TestRenamingTotalCentsBreaksTheContract(t *testing.T) {
	v2 := map[string]any{"42": map[string]any{"id": 42, "amountCents": 12_900, "currency": "KRW", "status": "paid"}}
	got, err := ReplayPact(OrderHandler(v2), pact(t))
	want := []string{"a request for order 42: missing keys totalCents"}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("mismatches = %q, %v; want %q", got, err, want)
	}
}

func TestDroppingAFieldNoConsumerReadsIsSafe(t *testing.T) {
	v3 := map[string]any{"42": map[string]any{"id": 42, "totalCents": 12_900, "currency": "KRW", "status": "paid"}}
	if got, _ := ReplayPact(OrderHandler(v3), pact(t)); len(got) != 0 {
		t.Fatalf("mismatches = %v", got)
	}
}

func TestChangingATypeBreaksTheContract(t *testing.T) {
	text := map[string]any{"42": map[string]any{"id": 42, "totalCents": "129.00", "currency": "KRW"}}
	got, _ := ReplayPact(OrderHandler(text), pact(t))
	want := []string{"a request for order 42: $.totalCents is 129.00, want integer like 12900"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("mismatches = %q; want %q", got, want)
	}
}
