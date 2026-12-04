// Package coveringindex checks from EXPLAIN output whether a query is answered from an index
// alone, so a test or a CI job can catch a change that stops a hot query being covered.
//
//   - PostgreSQL: pass EXPLAIN (ANALYZE) text. An Index Only Scan still visits the heap for rows
//     on pages the visibility map doesn't mark all-visible; ANALYZE reports them as Heap Fetches.
//   - MySQL: pass key and Extra from the table's row of traditional EXPLAIN output. "Using index"
//     means the columns came from the index tree alone; "Using index condition" does not.
package coveringindex

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

// Check is the verdict on one plan.
type Check struct {
	IsCovered bool
	// HeapFetches is the PostgreSQL Heap Fetches total, or -1 when not reported.
	HeapFetches int
	Reason      string
}

var (
	indexOnlyScan = regexp.MustCompile(`\bIndex Only Scan\b`)
	heapFetches   = regexp.MustCompile(`Heap Fetches: (\d+)`)
)

// CheckPostgresPlan reads PostgreSQL EXPLAIN (ANALYZE) text.
func CheckPostgresPlan(plan string) Check {
	if !indexOnlyScan.MatchString(plan) {
		return Check{IsCovered: false, HeapFetches: -1, Reason: "no Index Only Scan in the plan"}
	}
	matches := heapFetches.FindAllStringSubmatch(plan, -1)
	if len(matches) == 0 {
		return Check{IsCovered: true, HeapFetches: -1, Reason: "Index Only Scan (run EXPLAIN ANALYZE for Heap Fetches)"}
	}
	total := 0
	for _, match := range matches {
		n, _ := strconv.Atoi(match[1])
		total += n
	}
	if total == 0 {
		return Check{IsCovered: true, HeapFetches: 0, Reason: "Index Only Scan with Heap Fetches: 0"}
	}
	return Check{
		IsCovered:   false,
		HeapFetches: total,
		Reason:      fmt.Sprintf("Index Only Scan visited the heap %d times: pages not all-visible, VACUUM is behind", total),
	}
}

// CheckMysqlExplain reads key and Extra of one row of MySQL's traditional EXPLAIN output.
// An empty key means no index was used.
func CheckMysqlExplain(key, extra string) Check {
	if key == "" {
		return Check{IsCovered: false, HeapFetches: -1, Reason: "no index used"}
	}
	for _, note := range strings.Split(extra, ";") {
		note = strings.TrimSpace(note)
		// "Using index for group-by" and "Using index for skip scan" read the index alone too.
		if note == "Using index" || strings.HasPrefix(note, "Using index for ") {
			return Check{IsCovered: true, HeapFetches: -1, Reason: fmt.Sprintf("Using index (%s)", key)}
		}
	}
	return Check{IsCovered: false, HeapFetches: -1, Reason: key + " needs a row lookup for other columns"}
}
