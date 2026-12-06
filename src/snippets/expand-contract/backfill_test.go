package expandcontract

import (
	"context"
	"database/sql"
	"errors"
	"reflect"
	"testing"
	"time"
)

type result int64

func (r result) LastInsertId() (int64, error) { return 0, nil }
func (r result) RowsAffected() (int64, error) { return int64(r), nil }

type fakeDB struct {
	ranges [][2]int64
	failAt int64
}

func (f *fakeDB) ExecContext(_ context.Context, query string, args ...any) (sql.Result, error) {
	if query != Backfill {
		return nil, errors.New("unexpected query")
	}
	from, to := args[0].(int64), args[1].(int64)
	if f.failAt != 0 && from == f.failAt {
		return nil, errors.New("lock timeout")
	}
	f.ranges = append(f.ranges, [2]int64{from, to})
	return result(to - from + 1), nil
}

func TestRunCoversRangeInBatches(t *testing.T) {
	db := &fakeDB{}
	stats, err := Run(context.Background(), db, 1, 25, Options{BatchSize: 10})
	if err != nil {
		t.Fatal(err)
	}
	want := [][2]int64{{1, 10}, {11, 20}, {21, 25}}
	if !reflect.DeepEqual(db.ranges, want) || stats.Batches != 3 || stats.RowsAffected != 25 {
		t.Fatalf("got %v %+v", db.ranges, stats)
	}
}

func TestRunStopsAtError(t *testing.T) {
	db := &fakeDB{failAt: 11}
	stats, err := Run(context.Background(), db, 1, 25, Options{BatchSize: 10})
	if err == nil || stats.Batches != 1 {
		t.Fatalf("got %+v, %v", stats, err)
	}
}

func TestRunRejectsBadBatchAndHonoursContext(t *testing.T) {
	if _, err := Run(context.Background(), &fakeDB{}, 1, 5, Options{}); err == nil {
		t.Fatal("want an error for batch size 0")
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	stats, err := Run(ctx, &fakeDB{}, 1, 25, Options{BatchSize: 10, Pause: time.Hour})
	if !errors.Is(err, context.Canceled) || stats.Batches != 1 {
		t.Fatalf("got %+v, %v", stats, err)
	}
}
