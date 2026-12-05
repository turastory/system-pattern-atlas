package rollout

import (
	"reflect"
	"testing"
	"time"
)

// fakeCells fails every request of a cell running the bad version while the bake runs.
type fakeCells struct {
	version map[string]string
	errors  map[string]int
	pushes  []string
}

func newFake(cells ...string) *fakeCells {
	f := &fakeCells{version: map[string]string{}, errors: map[string]int{}}
	for _, c := range cells {
		f.version[c] = "v1"
	}
	return f
}

func (f *fakeCells) Push(cell, version string) error {
	f.version[cell] = version
	f.pushes = append(f.pushes, cell+"="+version)
	return nil
}

func (f *fakeCells) Errors(cell string) int { return f.errors[cell] }

// bake simulates traffic during the bake: 10 errors for each cell on the bad version.
func (f *fakeCells) bake(time.Duration) {
	for cell, v := range f.version {
		if v == "bad" {
			f.errors[cell] += 10
		}
	}
}

func TestBadVersionStopsAtTheFirstCell(t *testing.T) {
	f := newFake("cell-1", "cell-2", "cell-3")
	plan := OneByOne([]string{"cell-1", "cell-2", "cell-3"}, 2*time.Second)
	plan.Sleep = f.bake
	res, err := plan.Run(f, "bad", "v1")
	if err != nil {
		t.Fatal(err)
	}
	if !res.Halted || !reflect.DeepEqual(res.RolledBack, []string{"cell-1"}) || len(res.Deployed) != 0 {
		t.Fatalf("result %+v", res)
	}
	if f.version["cell-2"] != "v1" || f.version["cell-3"] != "v1" || f.version["cell-1"] != "v1" {
		t.Fatalf("versions %v", f.version)
	}
}

func TestBadVersionInOneWaveReachesEveryCell(t *testing.T) {
	f := newFake("cell-1", "cell-2", "cell-3")
	plan := Plan{Waves: [][]string{{"cell-1", "cell-2", "cell-3"}}, Sleep: f.bake}
	res, _ := plan.Run(f, "bad", "v1")
	if len(res.RolledBack) != 3 || f.errors["cell-3"] == 0 {
		t.Fatalf("result %+v errors %v", res, f.errors)
	}
}

func TestGoodVersionReachesEveryCell(t *testing.T) {
	f := newFake("cell-1", "cell-2", "cell-3")
	plan := OneByOne([]string{"cell-1", "cell-2", "cell-3"}, time.Second)
	plan.Sleep = f.bake
	res, _ := plan.Run(f, "v2", "v1")
	if res.Halted || !reflect.DeepEqual(res.Deployed, []string{"cell-1", "cell-2", "cell-3"}) {
		t.Fatalf("result %+v", res)
	}
}
