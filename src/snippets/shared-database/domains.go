// Package shareddb finds queries that reach across schema domains in a shared database. Each
// table belongs to one domain (the team that owns it); a query may name only tables of its own
// team's domain. Run in CI, it lists today's crossings and stops new ones while the tables
// still share one database.
package shareddb

import (
	"regexp"
	"slices"
	"strings"
)

// Query is one SQL statement and the team whose code runs it.
type Query struct {
	Name string
	Team string
	SQL  string
}

// Violation is a query that names tables owned by another team.
type Violation struct {
	Query   string
	Team    string
	Foreign []string // foreign tables, sorted
}

// tableRef finds the table after FROM, JOIN, UPDATE, INTO or TABLE. It is enough for the
// statements in shared-schema.sql; a production linter would use the database's own parser.
var tableRef = regexp.MustCompile(`(?i)\b(?:from|join|update|into|table)\s+([a-z_][a-z0-9_]*)`)

// Tables lists the tables a statement names, sorted and without repeats.
func Tables(sql string) []string {
	var tables []string
	for _, m := range tableRef.FindAllStringSubmatch(sql, -1) {
		name := strings.ToLower(m[1])
		if !slices.Contains(tables, name) {
			tables = append(tables, name)
		}
	}
	slices.Sort(tables)
	return tables
}

// Lint returns the queries that name a table whose owner (from owners: table to team) is not
// the query's team. Tables with no owner are reported as foreign too.
func Lint(owners map[string]string, queries []Query) []Violation {
	var violations []Violation
	for _, q := range queries {
		var foreign []string
		for _, table := range Tables(q.SQL) {
			if owners[table] != q.Team {
				foreign = append(foreign, table)
			}
		}
		if len(foreign) > 0 {
			violations = append(violations, Violation{Query: q.Name, Team: q.Team, Foreign: foreign})
		}
	}
	return violations
}
