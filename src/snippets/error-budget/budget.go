// Package errorbudget turns an SLO into an error budget and applies an error budget policy.
//
// The budget is the share of events the SLO allows to fail: (1 - objective) times the eligible
// events in the window. 99.9% over 3,000,000 requests allows 3,000 bad requests; over 30 days of
// time it allows 43.2 minutes. Ledger keeps the window's counts; Decide applies the policy of the
// SRE Workbook's example: with the budget spent, halt changes other than P0 and security fixes,
// and a single incident that took more than 20% of the budget needs a postmortem.
package errorbudget

import (
	"math"
	"time"
)

// clean drops the float noise of 1 - 0.999 (0.0010000000000000009) at a millionth of an event.
func clean(v float64) float64 { return math.Round(v*1e6) / 1e6 }

// Allowed is the number of events the objective lets fail out of eligible events.
func Allowed(objective float64, eligible int64) float64 {
	return clean((1 - objective) * float64(eligible))
}

// Downtime is the time the objective lets the service be down over window, for an SLO counted in
// time rather than requests.
func Downtime(objective float64, window time.Duration) time.Duration {
	return time.Duration(clean((1-objective)*window.Seconds()) * float64(time.Second))
}

// Ledger is one SLO window: its objective, the eligible events and the bad ones so far.
type Ledger struct {
	Objective float64
	Eligible  int64
	Bad       int64
}

// Budget is the number of bad events the window allows.
func (l Ledger) Budget() float64 { return Allowed(l.Objective, l.Eligible) }

// Consumed is the share of the budget spent: 1 means all of it, more means the SLO was missed.
func (l Ledger) Consumed() float64 {
	b := l.Budget()
	if b == 0 {
		return math.Inf(1)
	}
	return float64(l.Bad) / b
}

// Remaining is the share of the budget left, 1 - Consumed; negative once overspent.
func (l Ledger) Remaining() float64 { return 1 - l.Consumed() }

// Change is what a team wants to ship.
type Change int

const (
	Feature Change = iota
	P0Fix
	SecurityFix
)

// Decide applies the policy: while budget remains every change ships; once it is spent only P0
// and security fixes do, until the service is back within its SLO.
func Decide(l Ledger, c Change) (isAllowed bool) {
	if l.Consumed() < 1 {
		return true
	}
	return c == P0Fix || c == SecurityFix
}

// NeedsPostmortem reports whether one incident's bad events took more than 20% of the budget.
func NeedsPostmortem(l Ledger, incidentBad int64) bool {
	return float64(incidentBad) > 0.2*l.Budget()
}
