package solid

import (
	"reflect"
	"testing"
	"time"
)

func TestEveryStoreRunsTheContract(t *testing.T) {
	cases := map[string]struct {
		fresh  func() Store
		failed []string
	}{
		"map":     {func() Store { return MapStore{} }, nil},
		"bounded": {func() Store { return &BoundedStore{Cap: 3} }, []string{"keeps every key put"}},
	}
	for name, c := range cases {
		if got := Contract(c.fresh); !reflect.DeepEqual(got, c.failed) {
			t.Errorf("%s: %v", name, got)
		}
	}
}

type sweepFake struct{ deleted []string }

func (*sweepFake) List(string) ([]string, error) { return []string{"a", "b"}, nil }
func (f *sweepFake) Delete(k string) error       { f.deleted = append(f.deleted, k); return nil }

func TestSweepNeedsATwoMethodFake(t *testing.T) {
	f := &sweepFake{}
	if n, err := Sweep(f, ""); err != nil || n != 2 || len(f.deleted) != 2 {
		t.Fatal(n, err, f.deleted)
	}
}

type recorder struct{ to []string }

func (r *recorder) Notify(to, _ string) error { r.to = append(r.to, to); return nil }

func TestRemindersWithoutAMailServer(t *testing.T) {
	now := time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)
	r := &recorder{}
	n, err := SendReminders(r, now, []Invoice{
		{ID: "1", Email: "a@example.com", Due: now.AddDate(0, 0, -1)},
		{ID: "2", Email: "b@example.com", Due: now.AddDate(0, 0, 1)},
		{ID: "3", Email: "c@example.com", Due: now.AddDate(0, 0, -3), Paid: true},
	})
	if err != nil || n != 1 || !reflect.DeepEqual(r.to, []string{"a@example.com"}) {
		t.Fatal(n, err, r.to)
	}
}
