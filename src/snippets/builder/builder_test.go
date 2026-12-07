package builder

import (
	"testing"
	"time"
)

func TestDefaultsAndExplicitZero(t *testing.T) {
	b, err := New("https://payments.internal").Retries(0).Build()
	if err != nil || b.Retries() != 0 || b.Timeout() != 10*time.Second {
		t.Fatalf("builder: %+v %v", b, err)
	}
	o, err := NewClient("https://payments.internal", WithRetries(0))
	if err != nil || o.Retries() != 0 || o.UserAgent() != "shop/1.0" {
		t.Fatalf("options: %+v %v", o, err)
	}
}

func TestInvalidCombinationIsRejectedAtBuild(t *testing.T) {
	if c, err := New("https://billing.internal").TLS("/etc/client.crt", "").Build(); err == nil {
		t.Fatalf("builder built %+v", c)
	}
	if c, err := NewClient("https://billing.internal", WithTLS("/etc/client.crt", "")); err == nil {
		t.Fatalf("options built %+v", c)
	}
	if _, err := NewClient("https://x.internal", WithTimeout(0)); err == nil {
		t.Fatal("zero timeout accepted")
	}
}

func TestBuildReturnsACopy(t *testing.T) {
	b := New("https://x.internal").Timeout(time.Second)
	first, _ := b.Build()
	b.Timeout(time.Minute)
	if first.Timeout() != time.Second {
		t.Fatalf("built client changed to %v", first.Timeout())
	}
}

// go test -bench . -benchmem: building one client with three settings each way.
var sink *Client

func BenchmarkBuilder(b *testing.B) {
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		sink, _ = New("https://x.internal").Timeout(2 * time.Second).Retries(5).UserAgent("bench/1.0").Build()
	}
}

func BenchmarkFunctionalOptions(b *testing.B) {
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		sink, _ = NewClient("https://x.internal", WithTimeout(2*time.Second), WithRetries(5), WithUserAgent("bench/1.0"))
	}
}
