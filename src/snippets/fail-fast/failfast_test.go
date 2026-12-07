package failfast

import (
	"strings"
	"testing"
)

func settings(values map[string]string) func(string) string {
	return func(key string) string { return values[key] }
}

func TestLoadAcceptsValidSettings(t *testing.T) {
	cfg, err := Load(settings(map[string]string{
		"REFUND_WEBHOOK_URL": "https://hooks.example.com/refund",
		"DISCOUNT_RATE":      "0.15",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.RefundWebhook.Host != "hooks.example.com" || cfg.Pricer.Quote(10_000) != 8_500 {
		t.Fatalf("cfg = %+v", cfg)
	}
}

func TestLoadNamesEveryBadVariable(t *testing.T) {
	_, err := Load(settings(map[string]string{
		"REFUND_WEBHOOK_URL": "hooks.example.com/refund",
		"DISCOUNT_RATE":      "15",
	}))
	if err == nil {
		t.Fatal("want an error")
	}
	for _, name := range []string{`REFUND_WEBHOOK_URL="hooks.example.com/refund"`, `DISCOUNT_RATE="15"`} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("error %q does not name %s", err, name)
		}
	}
}

func TestNewPricerChecksTheRateOnce(t *testing.T) {
	for _, raw := range []string{"15", "-0.1", "1", "abc", ""} {
		if _, err := NewPricer(raw); err == nil {
			t.Errorf("NewPricer(%q) accepted", raw)
		}
	}
	p, err := NewPricer("0.15")
	if err != nil {
		t.Fatal(err)
	}
	if got := p.Quote(10_000); got != 8_500 {
		t.Fatalf("Quote(10000) = %d, want 8500", got)
	}
}
