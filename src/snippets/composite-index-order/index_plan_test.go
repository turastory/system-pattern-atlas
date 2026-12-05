package compositeindexorder

import (
	"reflect"
	"testing"
)

// Expected verdicts match the runs recorded on mysql:8.4.13 and postgres:17.12
// (research/verify/composite-index-order/results.tsv).
var good = []string{"customer_id", "status", "created_at"}

func TestAccessAndFilter(t *testing.T) {
	cases := []struct {
		name   string
		index  []string
		where  map[string]Condition
		access []string
		filter []string
	}{
		// MySQL read 214 entries for 214 rows.
		{"equalities then range", good,
			map[string]Condition{"customer_id": Eq, "status": Eq, "created_at": Range},
			[]string{"customer_id", "status", "created_at"}, []string{}},
		// MySQL read 1,069 entries for 214 rows.
		{"range in the middle", []string{"customer_id", "created_at", "status"},
			map[string]Condition{"customer_id": Eq, "status": Eq, "created_at": Range},
			[]string{"customer_id", "created_at"}, []string{"status"}},
		// MySQL read 3,214 entries for 856 rows.
		{"range on status", good,
			map[string]Condition{"customer_id": Eq, "status": Range, "created_at": Range},
			[]string{"customer_id", "status"}, []string{"created_at"}},
		{"no leading column", good,
			map[string]Condition{"status": Eq, "created_at": Range},
			[]string{}, []string{"status", "created_at"}},
		{"column outside the index", good,
			map[string]Condition{"customer_id": Eq, "amount": Range},
			[]string{"customer_id"}, []string{"amount"}},
	}
	for _, c := range cases {
		plan := PlanIndexScan(c.index, c.where, nil)
		if !reflect.DeepEqual(plan.AccessColumns, c.access) || !reflect.DeepEqual(plan.FilterColumns, c.filter) {
			t.Errorf("%s: %+v", c.name, plan)
		}
	}
	if !PlanIndexScan(good, map[string]Condition{"status": Eq}, nil).IsLeadingColumnMissing {
		t.Error("leading column should be missing")
	}
}

func TestSortAvoided(t *testing.T) {
	cases := []struct {
		name    string
		where   map[string]Condition
		orderBy []string
		want    bool
	}{
		{"eq eq order", map[string]Condition{"customer_id": Eq, "status": Eq}, []string{"created_at"}, true},
		{"eq gap order (Using filesort)", map[string]Condition{"customer_id": Eq}, []string{"created_at"}, false},
		{"eq full order", map[string]Condition{"customer_id": Eq}, []string{"status", "created_at"}, true},
		{"eq in order (Using filesort)", map[string]Condition{"customer_id": Eq, "status": In}, []string{"created_at"}, false},
	}
	for _, c := range cases {
		if got := PlanIndexScan(good, c.where, c.orderBy).IsSortAvoided; got != c.want {
			t.Errorf("%s: got %v", c.name, got)
		}
	}
}
