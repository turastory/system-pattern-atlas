package shareddb

import (
	"fmt"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// queries reads the named queries of shared-schema.sql; the team is the name's prefix.
func queries(t *testing.T) []Query {
	t.Helper()
	raw, err := os.ReadFile("shared-schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	var out []Query
	parts := regexp.MustCompile(`(?m)^-- `).Split(string(raw), -1)
	for _, part := range parts {
		if !strings.HasPrefix(part, "name: ") {
			continue
		}
		head, body, _ := strings.Cut(part, "\n")
		name := strings.TrimSpace(strings.TrimPrefix(head, "name: "))
		team, _, _ := strings.Cut(name, ".")
		out = append(out, Query{Name: name, Team: team, SQL: body})
	}
	return out
}

var owners = map[string]string{"customers": "customer", "orders": "order"}

func TestTables(t *testing.T) {
	got := Tables("SELECT c.email FROM customers c JOIN orders o ON o.customer_id = c.id JOIN customers x")
	if !slices.Equal(got, []string{"customers", "orders"}) {
		t.Fatalf("got %v", got)
	}
}

func TestLintFindsEveryCrossTeamQueryInSharedSchema(t *testing.T) {
	qs := queries(t)
	if len(qs) != 7 {
		t.Fatalf("read %d queries", len(qs))
	}
	got := Lint(owners, qs)
	want := []Violation{
		{Query: "order.receipt", Team: "order", Foreign: []string{"customers"}},
		{Query: "order.credit_check", Team: "order", Foreign: []string{"customers"}},
		{Query: "billing.dunning", Team: "billing", Foreign: []string{"customers", "orders"}},
		{Query: "billing.big_accounts", Team: "billing", Foreign: []string{"customers"}},
	}
	if !slices.EqualFunc(got, want, func(a, b Violation) bool {
		return a.Query == b.Query && a.Team == b.Team && slices.Equal(a.Foreign, b.Foreign)
	}) {
		t.Fatalf("got %+v", got)
	}
}

func TestLintPassesQueriesInsideTheirDomain(t *testing.T) {
	q := []Query{{Name: "order.history", Team: "order", SQL: "SELECT id FROM orders WHERE customer_id = ?"}}
	if got := Lint(owners, q); len(got) != 0 {
		t.Fatalf("got %+v", got)
	}
}

// TestRecord prints the lint result results.tsv keeps (research/verify/shared-database/run.sh).
func TestRecord(t *testing.T) {
	if os.Getenv("SD_RECORD") == "" {
		t.Skip("set SD_RECORD=1 to print the recorded numbers")
	}
	qs := queries(t)
	got := Lint(owners, qs)
	names := make([]string, 0, len(got))
	for _, v := range got {
		names = append(names, v.Query)
	}
	fmt.Printf("RECORD sd_lint\tqueries=%d cross_team=%d names=%s\n", len(qs), len(got), strings.Join(names, ","))
}
