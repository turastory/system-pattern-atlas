package coveringindex

import "testing"

// Plans recorded on postgres:17.12 and mysql:8.4.13 (research/verify/covering-index/results.tsv).
const (
	afterVacuum = "Index Only Scan using orders_customer_amount on orders (actual rows=100 loops=1) | Index Cond: (customer_id = 42) | Heap Fetches: 0 | Buffers: shared hit=4"
	afterUpdate = "Index Only Scan using orders_customer_amount on orders (actual rows=100 loops=1) | Index Cond: (customer_id = 42) | Heap Fetches: 16 | Buffers: shared hit=20"
	bitmap      = "Bitmap Heap Scan on orders (actual rows=100 loops=1) | Recheck Cond: (customer_id = 42) | Heap Blocks: exact=100 | Buffers: shared hit=100 read=2"
)

func TestPostgresPlans(t *testing.T) {
	if got := CheckPostgresPlan(afterVacuum); !got.IsCovered || got.HeapFetches != 0 {
		t.Fatalf("after VACUUM: %+v", got)
	}
	if got := CheckPostgresPlan(afterUpdate); got.IsCovered || got.HeapFetches != 16 {
		t.Fatalf("after UPDATE: %+v", got)
	}
	if got := CheckPostgresPlan(bitmap); got.IsCovered {
		t.Fatalf("bitmap: %+v", got)
	}
}

func TestMysqlExplain(t *testing.T) {
	cases := []struct {
		key, extra string
		want       bool
	}{
		{"orders_customer_amount", "Using index", true},
		{"orders_customer", "", false},
		{"i", "Using index condition", false},
		{"i", "Using where; Using index for skip scan", true},
		{"", "Using where", false},
	}
	for _, c := range cases {
		if got := CheckMysqlExplain(c.key, c.extra); got.IsCovered != c.want {
			t.Errorf("%q %q: %+v", c.key, c.extra, got)
		}
	}
}
