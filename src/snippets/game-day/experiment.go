// Package gameday runs one game-day experiment: state a hypothesis (this alert fires within N
// seconds, users keep at least this success share), inject one fault, watch once a second, run
// the runbook step after the alert fires, and stop early when the abort condition holds. The
// fault is always reverted before Run returns.
//
// Probes are passed in, so the same loop drives `docker kill` in a lab, a fault endpoint, or a
// cloud fault-injection API.
package gameday

import (
	"context"
	"fmt"
)

// Experiment is the plan written down before the game day.
type Experiment struct {
	Name          string
	Hypothesis    string
	Alert         string
	DetectWithinS int
	MinSuccess    float64
	// Abort when the error share is above MaxErrorShare for AbortChecks checks in a row.
	MaxErrorShare float64
	AbortChecks   int
	MaxDurationS  int
	// RunbookAfterS is the delay after the alert fires; negative means no runbook step.
	RunbookAfterS int
}

// Observation is one check: the share of failed user requests and whether the alert fires.
type Observation struct {
	ErrorShare float64
	Firing     bool
}

// Probes touch the system under test.
type Probes interface {
	Inject(ctx context.Context) error
	Revert(ctx context.Context) error
	Runbook(ctx context.Context) error
	Observe(ctx context.Context, alert string) (Observation, error)
	// Tick waits one second.
	Tick(ctx context.Context) error
}

// Verdict of one experiment.
type Verdict string

const (
	Pass    Verdict = "pass"
	Gap     Verdict = "gap"
	Aborted Verdict = "aborted"
)

// Outcome of Run. DetectS, AbortedAtS and RunbookAtS are -1 when they did not happen.
type Outcome struct {
	Verdict    Verdict
	DetectS    int
	AbortedAtS int
	RunbookAtS int
	Success    float64
	Log        []string
}

// Judge returns Aborted if the run was aborted, Pass if the alert fired in time and success held,
// and Gap otherwise.
func Judge(e Experiment, detectS int, success float64, aborted bool) Verdict {
	if aborted {
		return Aborted
	}
	if detectS >= 0 && detectS <= e.DetectWithinS && success >= e.MinSuccess {
		return Pass
	}
	return Gap
}

// Run injects the fault, watches, and always reverts it.
func Run(ctx context.Context, e Experiment, p Probes) (out Outcome, err error) {
	out = Outcome{DetectS: -1, AbortedAtS: -1, RunbookAtS: -1}
	out.Log = append(out.Log, "hypothesis: "+e.Hypothesis)
	if err = p.Inject(ctx); err != nil {
		return out, fmt.Errorf("inject: %w", err)
	}
	defer func() {
		if rerr := p.Revert(context.WithoutCancel(ctx)); rerr != nil && err == nil {
			err = fmt.Errorf("revert: %w", rerr)
		}
	}()
	streak, seconds, successSum := 0, 0, 0.0
	for s := 1; s <= e.MaxDurationS; s++ {
		if err = p.Tick(ctx); err != nil {
			return out, err
		}
		obs, oerr := p.Observe(ctx, e.Alert)
		if oerr != nil {
			return out, fmt.Errorf("observe: %w", oerr)
		}
		seconds++
		successSum += 1 - obs.ErrorShare
		if obs.Firing && out.DetectS < 0 {
			out.DetectS = s
			out.Log = append(out.Log, fmt.Sprintf("%d s: %s firing", s, e.Alert))
		}
		if obs.ErrorShare > e.MaxErrorShare {
			streak++
		} else {
			streak = 0
		}
		if streak >= e.AbortChecks {
			out.AbortedAtS = s
			out.Log = append(out.Log, fmt.Sprintf("%d s: abort, error share %.2f", s, obs.ErrorShare))
			break
		}
		if out.DetectS >= 0 && out.RunbookAtS < 0 && e.RunbookAfterS >= 0 && s >= out.DetectS+e.RunbookAfterS {
			if err = p.Runbook(ctx); err != nil {
				return out, fmt.Errorf("runbook: %w", err)
			}
			out.RunbookAtS = s
			out.Log = append(out.Log, fmt.Sprintf("%d s: runbook step run", s))
		}
	}
	out.Success = 1
	if seconds > 0 {
		out.Success = successSum / float64(seconds)
	}
	out.Verdict = Judge(e, out.DetectS, out.Success, out.AbortedAtS >= 0)
	out.Log = append(out.Log, "verdict: "+string(out.Verdict))
	return out, nil
}
