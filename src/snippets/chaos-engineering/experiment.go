// Package chaosengineering runs one chaos experiment inside a service: a small share of users
// goes to an experiment group and the same share to a control group, a fault is injected into
// the dependency calls of the experiment group only, and the steady-state metric of both groups
// is compared against the hypothesis. A monitor stops the injection when the experiment group
// leaves the steady state for failureThreshold checks in a row.
//
// The names follow Chaos Mesh where it has one (mode fixed-percent with value, latency,
// failureThreshold), so the same experiment can move to a cluster as a Workflow.
package chaosengineering

import (
	"context"
	"errors"
	"hash/fnv"
	"slices"
	"sync"
	"sync/atomic"
	"time"
)

// Group of a user in one experiment.
type Group int

const (
	Other Group = iota
	Control
	Experiment
)

// Assign puts percent% of users in Experiment and the next percent% in Control, by a stable
// hash of the user ID, so a user stays in one group for the whole run. With percent above 50
// there is no room left for a control group.
func Assign(user string, percent int) Group {
	h := fnv.New32a()
	h.Write([]byte(user)) // hash.Hash.Write never returns an error.
	bucket := int(h.Sum32() % 100)
	switch {
	case bucket < percent:
		return Experiment
	case percent <= 50 && bucket < 2*percent:
		return Control
	default:
		return Other
	}
}

// FaultKind is the real-world event the experiment injects.
type FaultKind int

const (
	NoFault FaultKind = iota
	// Latency adds Delay to the call.
	Latency
	// Error fails the call at once, like a dependency answering 503.
	Error
	// Blackhole never answers; the call waits until its context ends or the fault is reverted.
	Blackhole
)

// ErrInjected is the error an injected fault returns.
var ErrInjected = errors.New("chaos: injected fault")

// Dependency is one downstream call made on behalf of a user.
type Dependency func(ctx context.Context, user string) ([]string, error)

// Injector applies a fault to the calls of experiment-group users while it is running.
type Injector struct {
	Kind    FaultKind
	Delay   time.Duration
	Percent int

	on       atomic.Bool
	once     sync.Once
	reverted chan struct{}
}

// NewInjector returns a stopped injector for percent% of users.
func NewInjector(kind FaultKind, delay time.Duration, percent int) *Injector {
	return &Injector{Kind: kind, Delay: delay, Percent: percent, reverted: make(chan struct{})}
}

// Start begins injecting.
func (in *Injector) Start() { in.on.Store(true) }

// Stop reverts the fault: new calls run normally and blackholed calls return.
func (in *Injector) Stop() {
	in.on.Store(false)
	in.once.Do(func() { close(in.reverted) })
}

// Wrap returns dep with the fault applied to experiment-group users.
func (in *Injector) Wrap(dep Dependency) Dependency {
	return func(ctx context.Context, user string) ([]string, error) {
		if !in.on.Load() || Assign(user, in.Percent) != Experiment {
			return dep(ctx, user)
		}
		switch in.Kind {
		case Latency:
			select {
			case <-time.After(in.Delay):
			case <-ctx.Done():
				return nil, ctx.Err()
			}
		case Error:
			return nil, ErrInjected
		case Blackhole:
			select {
			case <-in.reverted:
				return nil, ErrInjected
			case <-ctx.Done():
				return nil, ctx.Err()
			}
		}
		return dep(ctx, user)
	}
}

// CallWithFallback calls dep with a deadline and returns fallback when the call fails or runs
// out of time. degraded reports that the fallback was used.
func CallWithFallback(
	ctx context.Context, dep Dependency, user string, timeout time.Duration, fallback []string,
) (result []string, degraded bool) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	result, err := dep(ctx, user)
	if err != nil {
		return fallback, true
	}
	return result, false
}

// Stats is the steady-state metric of one group: requests, successes and latencies seen by
// the client.
type Stats struct {
	Requests  int
	OK        int
	Latencies []time.Duration
}

// Add records one request.
func (s *Stats) Add(ok bool, latency time.Duration) {
	s.Requests++
	if ok {
		s.OK++
	}
	s.Latencies = append(s.Latencies, latency)
}

// SuccessRate is OK / Requests, or 1 with no requests.
func (s Stats) SuccessRate() float64 {
	if s.Requests == 0 {
		return 1
	}
	return float64(s.OK) / float64(s.Requests)
}

// P99 is the nearest-rank 99th percentile of the latencies.
func (s Stats) P99() time.Duration {
	if len(s.Latencies) == 0 {
		return 0
	}
	sorted := slices.Clone(s.Latencies)
	slices.Sort(sorted)
	rank := (99*len(sorted) + 99) / 100
	return sorted[rank-1]
}

// SteadyState is the measurable output that means "working normally".
type SteadyState struct {
	MinSuccess float64
	MaxP99     time.Duration
}

// Holds reports whether a group's metric is inside the steady state.
func (s SteadyState) Holds(st Stats) bool {
	return st.SuccessRate() >= s.MinSuccess && st.P99() <= s.MaxP99
}

// Verdict of the hypothesis "the steady state continues in both groups".
type Verdict string

const (
	Holds        Verdict = "holds"
	Disproved    Verdict = "disproved"
	Inconclusive Verdict = "inconclusive"
)

// Judge compares the two groups. When the control group is out of the steady state too, the
// cause may be outside the experiment, so the run proves nothing.
func Judge(steady SteadyState, control, experiment Stats) Verdict {
	switch {
	case !steady.Holds(control):
		return Inconclusive
	case steady.Holds(experiment):
		return Holds
	default:
		return Disproved
	}
}

// Monitor stops an experiment when the experiment group stays below MinSuccess for
// FailureThreshold checks in a row.
type Monitor struct {
	MinSuccess       float64
	FailureThreshold int
	bad              int
}

// Check takes the experiment group's requests that finished since the last check and reports
// whether to abort.
func (m *Monitor) Check(window Stats) bool {
	if window.SuccessRate() < m.MinSuccess {
		m.bad++
	} else {
		m.bad = 0
	}
	return m.bad >= m.FailureThreshold
}
