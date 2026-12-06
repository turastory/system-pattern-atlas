// Package tablepartitioning keeps a PostgreSQL table partitioned by month in shape: partitions
// for the coming months exist before rows arrive, and months past the retention period leave as
// whole partitions instead of through DELETE.
//
// A row whose key has no partition is refused ("no partition of relation ... found for row"),
// so Maintain creates Premake months ahead, as pg_partman's premake does. Old months are
// detached with DETACH PARTITION ... CONCURRENTLY, which takes only a SHARE UPDATE EXCLUSIVE
// lock on the parent but cannot run inside a transaction block and is refused while the table
// has a DEFAULT partition, then dropped.
package tablepartitioning

import (
	"context"
	"database/sql"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Execer is the part of *sql.DB or *sql.Conn that Maintain uses. Each statement runs on its own,
// outside a transaction, as DETACH ... CONCURRENTLY requires.
type Execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// Policy names the partitioned table and how far ahead and back its months reach.
type Policy struct {
	Table string
	// Months to create after the current one.
	Premake int
	// Whole months to keep before the current one; older partitions are dropped.
	KeepMonths int
}

// Month is the first day of a month in UTC.
type Month struct{ time.Time }

func monthOf(t time.Time) Month {
	t = t.UTC()
	return Month{time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)}
}

func (m Month) add(n int) Month { return Month{m.AddDate(0, n, 0)} }

// Name is the partition's table name, e.g. events_2026_03.
func (p Policy) Name(m Month) string {
	return fmt.Sprintf("%s_%04d_%02d", p.Table, m.Year(), int(m.Month()))
}

// parse reads the month back from a partition name; ok is false for other names (events_default).
func (p Policy) parse(name string) (Month, bool) {
	rest, found := strings.CutPrefix(name, p.Table+"_")
	if !found || len(rest) != 7 || rest[4] != '_' {
		return Month{}, false
	}
	year, err1 := strconv.Atoi(rest[:4])
	month, err2 := strconv.Atoi(rest[5:])
	if err1 != nil || err2 != nil || month < 1 || month > 12 {
		return Month{}, false
	}
	return Month{time.Date(year, time.Month(month), 1, 0, 0, 0, 0, time.UTC)}, true
}

// Plan lists the partitions to create (current month through Premake ahead, when missing) and
// the existing ones to drop (every month before the KeepMonths kept months).
func (p Policy) Plan(now time.Time, existing []string) (create []Month, drop []string) {
	current := monthOf(now)
	have := map[string]bool{}
	for _, name := range existing {
		have[name] = true
	}
	for i := 0; i <= p.Premake; i++ {
		if m := current.add(i); !have[p.Name(m)] {
			create = append(create, m)
		}
	}
	oldestKept := current.add(-p.KeepMonths)
	for _, name := range existing {
		if m, ok := p.parse(name); ok && m.Before(oldestKept.Time) {
			drop = append(drop, name)
		}
	}
	sort.Strings(drop)
	return create, drop
}

// Maintain runs Plan's statements one by one and returns the statements it ran. It stops at
// the first error; running it again picks up where it stopped.
func (p Policy) Maintain(ctx context.Context, db Execer, now time.Time, existing []string) ([]string, error) {
	create, drop := p.Plan(now, existing)
	var ran []string
	run := func(stmt string) error {
		if _, err := db.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("%s: %w", stmt, err)
		}
		ran = append(ran, stmt)
		return nil
	}
	for _, m := range create {
		stmt := fmt.Sprintf("CREATE TABLE IF NOT EXISTS %s PARTITION OF %s FOR VALUES FROM ('%s') TO ('%s')",
			p.Name(m), p.Table, m.Format("2006-01-02"), m.add(1).Format("2006-01-02"))
		if err := run(stmt); err != nil {
			return ran, err
		}
	}
	for _, name := range drop {
		if err := run(fmt.Sprintf("ALTER TABLE %s DETACH PARTITION %s CONCURRENTLY", p.Table, name)); err != nil {
			return ran, err
		}
		if err := run("DROP TABLE " + name); err != nil {
			return ran, err
		}
	}
	return ran, nil
}
