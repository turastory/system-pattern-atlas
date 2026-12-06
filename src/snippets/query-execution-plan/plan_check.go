// Package queryplan reads a PostgreSQL plan from EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) and
// points at the nodes worth a second look.
//
// PostgreSQL reports "Plan Rows" and "Actual Rows" per execution of a node. A node inside a
// nested loop runs once per outer row, and a parallel scan once per process, so Flatten
// multiplies both by "Actual Loops". Buffer counts are already totals.
package queryplan

import (
	"encoding/json"
	"fmt"
	"math"
	"strings"
)

// Node is one plan node of the JSON output, with the fields this package reads.
type Node struct {
	NodeType      string   `json:"Node Type"`
	ParallelAware bool     `json:"Parallel Aware"`
	Relation      string   `json:"Relation Name"`
	Index         string   `json:"Index Name"`
	PlanRows      float64  `json:"Plan Rows"`
	ActualRows    *float64 `json:"Actual Rows"`
	ActualLoops   float64  `json:"Actual Loops"`
	RemovedRows   float64  `json:"Rows Removed by Filter"`
	SharedHit     float64  `json:"Shared Hit Blocks"`
	SharedRead    float64  `json:"Shared Read Blocks"`
	Plans         []Node   `json:"Plans"`
}

// Row is one node of the flattened plan; rows are totals over all loops.
// PostgreSQL 17 rounds per-execution rows to whole numbers, so a total can be
// off by a few rows, and a parallel scan's estimate counts the leader as part of
// a process, so its total can be larger than the Gather's estimate.
type Row struct {
	Depth         int
	NodeType      string
	On            string
	Loops         float64
	EstimatedRows float64
	// ActualRows is -1 for a plan from EXPLAIN without ANALYZE.
	ActualRows float64
	Removed    float64
	Buffers    float64
}

// Parse reads the JSON array that EXPLAIN (FORMAT JSON) returns and flattens its plan.
func Parse(explainJSON []byte) ([]Row, error) {
	var out []struct {
		Plan Node `json:"Plan"`
	}
	if err := json.Unmarshal(explainJSON, &out); err != nil {
		return nil, fmt.Errorf("explain json: %w", err)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("explain json: no plan")
	}
	var rows []Row
	var visit func(n Node, depth int)
	visit = func(n Node, depth int) {
		loops := n.ActualLoops
		if loops == 0 {
			loops = 1
		}
		name := n.NodeType
		if n.ParallelAware {
			name = "Parallel " + name
		}
		var parts []string
		for _, part := range []string{n.Relation, n.Index} {
			if part != "" {
				parts = append(parts, part)
			}
		}
		on := strings.Join(parts, " using ")
		actual := -1.0
		if n.ActualRows != nil {
			actual = *n.ActualRows * loops
		}
		rows = append(rows, Row{
			Depth: depth, NodeType: name, On: on, Loops: loops,
			EstimatedRows: n.PlanRows * loops, ActualRows: actual,
			Removed: n.RemovedRows * loops, Buffers: n.SharedHit + n.SharedRead,
		})
		for _, child := range n.Plans {
			visit(child, depth+1)
		}
	}
	visit(out[0].Plan, 0)
	return rows, nil
}

// Misestimates returns the nodes whose estimate is factor times too high or too low.
func Misestimates(rows []Row, factor float64) []Row {
	var found []Row
	for _, r := range rows {
		if r.ActualRows < 0 {
			continue
		}
		ratio := math.Max(r.ActualRows, 1) / math.Max(r.EstimatedRows, 1)
		if ratio >= factor || ratio <= 1/factor {
			found = append(found, r)
		}
	}
	return found
}
