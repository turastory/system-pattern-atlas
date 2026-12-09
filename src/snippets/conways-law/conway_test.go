package conwayslaw

import (
	"math"
	"testing"
)

var rules = []Rule{
	{"*", "@shop/leads"},
	{"/catalog/", "@shop/catalog"},
	{"/order/", "@shop/order"},
	{"/payment/", "@shop/payment"},
}

func TestOwnerOfLastMatchWins(t *testing.T) {
	cases := map[string]string{
		"catalog/api":  "@shop/catalog",
		"/order/db/":   "@shop/order",
		"payment":      "@shop/payment",
		"docs/README":  "@shop/leads",
		"catalogue/ui": "@shop/leads", // a prefix of the name is not the directory
	}
	for p, want := range cases {
		if got := OwnerOf(rules, p); got != want {
			t.Errorf("OwnerOf(%q) = %q, want %q", p, got, want)
		}
	}
	if got := OwnerOf(rules[1:], "docs"); got != "" {
		t.Errorf("no matching rule: got %q", got)
	}
}

func TestCheckFlagsDependenciesWithoutAChannel(t *testing.T) {
	deps := []Edge{
		{"catalog/ui", "catalog/api"},
		{"order/api", "catalog/api"},
		{"payment/api", "catalog/api"},
	}
	channels := []Pair{{"@shop/order", "@shop/catalog"}, {"@shop/order", "@shop/payment"}}
	r := Check(rules, deps, channels)
	if r.Internal != 1 || len(r.CrossTeam) != 1 || len(r.Unchanneled) != 1 {
		t.Fatalf("report = %+v", r)
	}
	if r.Unchanneled[0] != (Edge{"payment/api", "catalog/api"}) {
		t.Errorf("unchanneled = %v", r.Unchanneled)
	}
	r = Check(rules, deps, append(channels, Pair{"@shop/catalog", "@shop/payment"}))
	if len(r.Unchanneled) != 0 || len(r.CrossTeam) != 2 {
		t.Errorf("with a catalog-payment channel: %+v", r)
	}
}

func TestPropagationCostMatchesMacCormacksExample(t *testing.T) {
	// Figure 2 of MacCormack, Rusnak and Baldwin: A calls B and C, B calls D, C calls E, E calls F.
	modules := []string{"A", "B", "C", "D", "E", "F"}
	deps := []Edge{{"A", "B"}, {"A", "C"}, {"B", "D"}, {"C", "E"}, {"E", "F"}}
	// Reachable including self: A 6, B 2, C 3, D 1, E 2, F 1 = 15 of 36.
	if got := PropagationCost(modules, deps); math.Abs(got-15.0/36) > 1e-12 {
		t.Errorf("PropagationCost = %v, want %v", got, 15.0/36)
	}
	if got := PropagationCost(modules, nil); math.Abs(got-1.0/6) > 1e-12 {
		t.Errorf("no dependencies: %v", got)
	}
}
