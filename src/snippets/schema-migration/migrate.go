// Package schemamigration plans versioned migrations the way Flyway, Rails and golang-migrate
// do: files named V<version>__<name>.sql run once each, in version order, and a ledger
// (schema_migrations) records the version, name and SHA-256 checksum of every applied file.
//
// Plan refuses to run when an applied file was edited (its checksum changed), when an applied
// file is gone, when two files share a version, or when a new file has a version below one that
// already ran. Applying is up to the caller: on PostgreSQL wrap each file and its ledger row in
// one transaction; on MySQL every DDL statement commits on its own, so a failure halfway leaves
// the statements before it applied and the ledger without the file.
package schemamigration

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"sort"
	"strconv"
)

// File is one migration file.
type File struct {
	Version int
	Name    string
	SQL     string
}

// Applied is one ledger row.
type Applied struct {
	Version  int
	Name     string
	Checksum string
}

var fileName = regexp.MustCompile(`^V(\d+)__(\w+)\.sql$`)

// ParseFile reads the version and name from a file name such as V3__add_plan.sql.
func ParseFile(name, sql string) (File, error) {
	m := fileName.FindStringSubmatch(name)
	if m == nil {
		return File{}, fmt.Errorf("migration file must be V<version>__<name>.sql, got %s", name)
	}
	version, err := strconv.Atoi(m[1])
	if err != nil {
		return File{}, err
	}
	return File{Version: version, Name: m[2], SQL: sql}, nil
}

// Checksum is the hex SHA-256 of a file's contents.
func Checksum(sql string) string {
	sum := sha256.Sum256([]byte(sql))
	return hex.EncodeToString(sum[:])
}

// Plan returns the files still to apply in version order, or the problems that forbid running.
func Plan(files []File, applied []Applied) (pending []File, problems []string) {
	sorted := append([]File(nil), files...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].Version < sorted[j].Version })
	byVersion := map[int]File{}
	for i, f := range sorted {
		if i > 0 && sorted[i-1].Version == f.Version {
			problems = append(problems, fmt.Sprintf("duplicate version V%d", f.Version))
		}
		byVersion[f.Version] = f
	}
	done := map[int]bool{}
	latest := 0
	for _, row := range applied {
		done[row.Version] = true
		if row.Version > latest {
			latest = row.Version
		}
		f, ok := byVersion[row.Version]
		switch {
		case !ok:
			problems = append(problems, fmt.Sprintf("applied V%d is missing", row.Version))
		case Checksum(f.SQL) != row.Checksum:
			problems = append(problems, fmt.Sprintf("checksum mismatch V%d", row.Version))
		}
	}
	for _, f := range sorted {
		if done[f.Version] {
			continue
		}
		if f.Version < latest {
			problems = append(problems, fmt.Sprintf("V%d is older than applied V%d", f.Version, latest))
		}
		pending = append(pending, f)
	}
	if len(problems) > 0 {
		return nil, problems
	}
	return pending, nil
}
