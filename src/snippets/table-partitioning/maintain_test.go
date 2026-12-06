package tablepartitioning

import (
	"context"
	"database/sql"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"
)

type fakeDB struct {
	ran    []string
	failOn string
}

func (f *fakeDB) ExecContext(_ context.Context, query string, _ ...any) (sql.Result, error) {
	if f.failOn != "" && strings.Contains(query, f.failOn) {
		return nil, errors.New("cannot detach partitions concurrently when a default partition exists")
	}
	f.ran = append(f.ran, query)
	return nil, nil
}

// The twelve months of 2026, like the recorded runs, plus a default partition.
func year2026() []string {
	names := []string{"events_default"}
	for m := 1; m <= 12; m++ {
		names = append(names, Policy{Table: "events"}.Name(Month{time.Date(2026, time.Month(m), 1, 0, 0, 0, 0, time.UTC)}))
	}
	return names
}

var policy = Policy{Table: "events", Premake: 2, KeepMonths: 10}

func TestPlanCreatesAheadAndDropsPastRetention(t *testing.T) {
	now := time.Date(2026, 12, 6, 15, 0, 0, 0, time.UTC)
	create, drop := policy.Plan(now, year2026())
	var names []string
	for _, m := range create {
		names = append(names, policy.Name(m))
	}
	if !reflect.DeepEqual(names, []string{"events_2027_01", "events_2027_02"}) {
		t.Fatalf("create %v", names)
	}
	// December and the ten months before it stay; January 2026 goes. The default is never dropped.
	if !reflect.DeepEqual(drop, []string{"events_2026_01"}) {
		t.Fatalf("drop %v", drop)
	}
}

func TestMaintainRunsEachStatementOnItsOwn(t *testing.T) {
	db := &fakeDB{}
	ran, err := policy.Maintain(context.Background(), db, time.Date(2026, 12, 31, 23, 59, 0, 0, time.UTC), year2026())
	if err != nil {
		t.Fatal(err)
	}
	want := []string{
		"CREATE TABLE IF NOT EXISTS events_2027_01 PARTITION OF events FOR VALUES FROM ('2027-01-01') TO ('2027-02-01')",
		"CREATE TABLE IF NOT EXISTS events_2027_02 PARTITION OF events FOR VALUES FROM ('2027-02-01') TO ('2027-03-01')",
		"ALTER TABLE events DETACH PARTITION events_2026_01 CONCURRENTLY",
		"DROP TABLE events_2026_01",
	}
	if !reflect.DeepEqual(ran, want) || !reflect.DeepEqual(db.ran, want) {
		t.Fatalf("ran %q", ran)
	}
}

func TestMaintainStopsAtTheFirstError(t *testing.T) {
	db := &fakeDB{failOn: "DETACH"}
	ran, err := policy.Maintain(context.Background(), db, time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC), year2026())
	if err == nil || !strings.Contains(err.Error(), "default partition") {
		t.Fatalf("err %v", err)
	}
	if len(ran) != 2 {
		t.Fatalf("ran %q, want only the two CREATE statements", ran)
	}
}

func TestPlanUsesUTCMonths(t *testing.T) {
	seoul := time.FixedZone("KST", 9*3600)
	// 2027-01-01 08:00 in Seoul is still December 31 in UTC.
	create, _ := Policy{Table: "events", Premake: 0}.Plan(time.Date(2027, 1, 1, 8, 0, 0, 0, seoul), nil)
	if len(create) != 1 || policy.Name(create[0]) != "events_2026_12" {
		t.Fatalf("create %v", create)
	}
}
