// Package compositeindexorder reads a query's conditions against a composite B-tree index's
// column order: which conditions bound the scanned range, which only filter entries inside it,
// and whether the index order can replace a sort.
//
// The rules are the ones the MySQL and PostgreSQL manuals give for B-tree indexes:
//   - Equality conditions on leading columns, plus a range condition on the first column without
//     an equality condition, bound the range. Columns after that range are checked inside it but
//     don't shrink it.
//   - IN (...) counts as equalities. MySQL calls it "equality range comparisons" and builds one
//     range per value; this code also lets later columns keep bounding each of those ranges, as
//     an equality does. That last part is a reading of the equality rule, not a recorded result.
//     IN still needs a sort for ORDER BY on the next column (recorded on MySQL and PostgreSQL).
//   - With no condition on the first column, no range is bounded: the database reads the whole
//     index, or uses skip scan (MySQL 8.0.13+, PostgreSQL 18+) when it estimates that cheaper.
//   - ORDER BY needs no sort when, after leading columns fixed by single-value equalities, the
//     ORDER BY columns are the next index columns in order, all in one direction.
//
// It doesn't predict the planner's choice and doesn't model skip scan. EXPLAIN is the final answer.
package compositeindexorder

import "sort"

// Condition is the kind of predicate on one column.
type Condition string

const (
	Eq    Condition = "eq"
	In    Condition = "in"
	Range Condition = "range"
)

// Plan is the verdict for one index and one query.
type Plan struct {
	// AccessColumns bound the range of index entries read, in index order.
	AccessColumns []string
	// FilterColumns only filter entries inside that range, or rows after it.
	FilterColumns []string
	// IsLeadingColumnMissing: no condition on the first index column.
	IsLeadingColumnMissing bool
	// IsSortAvoided: the index order already satisfies ORDER BY.
	IsSortAvoided bool
}

// PlanIndexScan applies the rules above. where maps column names to their condition.
func PlanIndexScan(index []string, where map[string]Condition, orderBy []string) Plan {
	plan := Plan{AccessColumns: []string{}, FilterColumns: []string{}}
	inIndex := map[string]bool{}
	for _, column := range index {
		inIndex[column] = true
	}
	isAccess := map[string]bool{}
	for _, column := range index {
		condition, ok := where[column]
		if !ok {
			break
		}
		plan.AccessColumns = append(plan.AccessColumns, column)
		isAccess[column] = true
		if condition == Range {
			break
		}
	}
	for _, column := range index {
		if _, ok := where[column]; ok && !isAccess[column] {
			plan.FilterColumns = append(plan.FilterColumns, column)
		}
	}
	// Conditions on columns outside the index are filters too; keep the output stable.
	for _, column := range sortedKeys(where) {
		if !inIndex[column] {
			plan.FilterColumns = append(plan.FilterColumns, column)
		}
	}
	if len(index) > 0 {
		_, ok := where[index[0]]
		plan.IsLeadingColumnMissing = !ok
	}

	next := 0
	for _, column := range index {
		if next == len(orderBy) {
			break
		}
		if column == orderBy[next] {
			next++
		} else if where[column] != Eq {
			break
		}
	}
	plan.IsSortAvoided = next == len(orderBy)
	return plan
}

func sortedKeys(where map[string]Condition) []string {
	keys := make([]string, 0, len(where))
	for key := range where {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}
