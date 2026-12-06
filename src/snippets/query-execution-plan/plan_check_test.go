package queryplan

import "testing"

// The Nested Loop of the recorded qp/stale-before run, trimmed to the fields Parse reads:
// stale statistics estimated 1 pending order, and 100,000 came back.
const staleJoin = `[{"Plan": {
  "Node Type": "Nested Loop", "Plan Rows": 1, "Actual Rows": 100000, "Actual Loops": 1,
  "Shared Hit Blocks": 300718, "Shared Read Blocks": 0,
  "Plans": [
    {"Node Type": "Index Scan", "Relation Name": "orders_stale", "Index Name": "orders_stale_status",
     "Plan Rows": 1, "Actual Rows": 100000, "Actual Loops": 1, "Shared Hit Blocks": 718},
    {"Node Type": "Index Scan", "Relation Name": "customers", "Index Name": "customers_pkey",
     "Plan Rows": 1, "Actual Rows": 1, "Actual Loops": 100000, "Shared Hit Blocks": 300000}
  ]}, "Execution Time": 50.23}]`

func TestParseMultipliesByLoops(t *testing.T) {
	rows, err := Parse([]byte(staleJoin))
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 3 {
		t.Fatalf("rows = %d, want 3", len(rows))
	}
	inner := rows[2]
	if inner.On != "customers using customers_pkey" || inner.Loops != 100000 || inner.ActualRows != 100000 {
		t.Fatalf("inner = %+v", inner)
	}
	if rows[0].Buffers != 300718 {
		t.Fatalf("buffers = %v", rows[0].Buffers)
	}
}

func TestMisestimatesFlagsTheStaleEstimate(t *testing.T) {
	rows, _ := Parse([]byte(staleJoin))
	found := Misestimates(rows, 10)
	if len(found) != 2 || found[0].NodeType != "Nested Loop" || found[1].On != "orders_stale using orders_stale_status" {
		t.Fatalf("found = %+v", found)
	}
}

func TestParallelScanWithoutAnalyze(t *testing.T) {
	rows, err := Parse([]byte(`[{"Plan": {"Node Type": "Gather", "Plan Rows": 100, "Plans": [
	  {"Node Type": "Seq Scan", "Parallel Aware": true, "Relation Name": "orders", "Plan Rows": 42}]}}]`))
	if err != nil {
		t.Fatal(err)
	}
	if rows[1].NodeType != "Parallel Seq Scan" || rows[1].On != "orders" || rows[1].ActualRows != -1 {
		t.Fatalf("scan = %+v", rows[1])
	}
	if len(Misestimates(rows, 10)) != 0 {
		t.Fatal("a plan without ANALYZE has nothing to compare")
	}
}
