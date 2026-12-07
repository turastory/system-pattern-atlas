package adapter

import (
	"context"
	"errors"
	"testing"
)

type fakeAcme struct {
	status string
	calls  []string
}

func (f *fakeAcme) CreatePayment(cents int64, currency, ref string) (string, string, error) {
	f.calls = append(f.calls, "create "+ref)
	return "pay_1", f.status, nil
}

func (f *fakeAcme) RefundPayment(id string, cents int64) error {
	f.calls = append(f.calls, "refund "+id)
	return nil
}

type fakeZeta struct{ calls []string }

func (f *fakeZeta) Authorize(_ context.Context, minor int64, currency, key string) (string, error) {
	if minor <= 0 {
		return "", errors.New("bad amount")
	}
	f.calls = append(f.calls, "authorize "+key)
	return "auth_1", nil
}

func (f *fakeZeta) Capture(_ context.Context, id string) (string, error) {
	f.calls = append(f.calls, "capture "+id)
	return "ch_1", nil
}

func (f *fakeZeta) Reverse(_ context.Context, ref string, minor int64, currency string) error {
	f.calls = append(f.calls, "reverse "+ref)
	return nil
}

func TestSameCheckoutOnEitherSDK(t *testing.T) {
	ctx := context.Background()
	acme := &fakeAcme{status: "succeeded"}
	zeta := &fakeZeta{}
	for _, tc := range []struct {
		g    Gateway
		want string
	}{{Acme{Client: acme}, "pay_1"}, {Zeta{API: zeta}, "ch_1"}} {
		id, err := PlaceOrder(ctx, tc.g, "o-1", 1999)
		if err != nil || id != tc.want {
			t.Fatalf("%T: %q %v", tc.g, id, err)
		}
		if err := tc.g.Refund(ctx, id, 1999); err != nil {
			t.Fatal(err)
		}
	}
	if len(acme.calls) != 2 || acme.calls[0] != "create order-o-1" {
		t.Fatalf("acme calls %v", acme.calls)
	}
	if len(zeta.calls) != 3 || zeta.calls[1] != "capture auth_1" {
		t.Fatalf("zeta calls %v", zeta.calls)
	}
}

func TestStatusBecomesError(t *testing.T) {
	if _, err := PlaceOrder(context.Background(), Acme{Client: &fakeAcme{status: "failed"}}, "o-2", 100); err == nil {
		t.Fatal("failed payment accepted")
	}
	if _, err := PlaceOrder(context.Background(), Zeta{API: &fakeZeta{}}, "o-3", 0); err == nil {
		t.Fatal("zero amount accepted")
	}
}

// go test -bench . -benchmem: the cost of one call through the adapter and the interface.
type countingAcme struct{ n int64 }

func (c *countingAcme) CreatePayment(cents int64, _, _ string) (string, string, error) {
	c.n += cents
	return "pay_1", "succeeded", nil
}

func (c *countingAcme) RefundPayment(string, int64) error { return nil }

var sink string

func BenchmarkSDKDirect(b *testing.B) {
	client := &countingAcme{}
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		sink, _, _ = client.CreatePayment(1999, "USD", "order-1")
	}
}

func BenchmarkThroughAdapter(b *testing.B) {
	var g Gateway = Acme{Client: &countingAcme{}}
	ctx := context.Background()
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		sink, _ = g.Charge(ctx, "order-1", 1999)
	}
}
