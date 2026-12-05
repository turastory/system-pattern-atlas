// Package rollout deploys a version cell by cell: it pushes one wave of cells, waits a bake
// time, and rolls the wave back and halts when the wave's error count rose. Later waves never see
// the bad version, so a bad change reaches only the customers of the first wave.
//
// AWS Well-Architected describes deploying cell-based workloads in waves, cell by cell or a set
// of cells at a time, rolling back on any sign of failure.
// https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/cell-deployment.html
// The entry's recorded runs use the same steps against Envoy's upstream_rq_5xx counters.
package rollout

import "time"

// Cells is how the rollout talks to the cells.
type Cells interface {
	// Push sets the version of every host in cell.
	Push(cell, version string) error
	// Errors returns the 5xx count of cell so far (a monotonic counter).
	Errors(cell string) int
}

// Plan is the waves in order and how long each bakes.
type Plan struct {
	Waves [][]string
	Bake  time.Duration
	Sleep func(time.Duration) // time.Sleep when nil
}

// Result says how far the rollout went.
type Result struct {
	Deployed   []string // cells that kept the new version
	RolledBack []string // cells of the wave that failed
	Halted     bool
}

// Run pushes version wave by wave, rolling a failing wave back to previous.
func (p Plan) Run(c Cells, version, previous string) (Result, error) {
	sleep := p.Sleep
	if sleep == nil {
		sleep = time.Sleep
	}
	var res Result
	for _, wave := range p.Waves {
		before := map[string]int{}
		for _, cell := range wave {
			before[cell] = c.Errors(cell)
			if err := c.Push(cell, version); err != nil {
				return res, err
			}
		}
		sleep(p.Bake)
		seen := 0
		for _, cell := range wave {
			seen += c.Errors(cell) - before[cell]
		}
		if seen > 0 {
			for _, cell := range wave {
				if err := c.Push(cell, previous); err != nil {
					return res, err
				}
			}
			res.RolledBack = append(res.RolledBack, wave...)
			res.Halted = true
			return res, nil
		}
		res.Deployed = append(res.Deployed, wave...)
	}
	return res, nil
}

// OneByOne is a plan of one cell per wave.
func OneByOne(cells []string, bake time.Duration) Plan {
	waves := make([][]string, len(cells))
	for i, cell := range cells {
		waves[i] = []string{cell}
	}
	return Plan{Waves: waves, Bake: bake}
}
