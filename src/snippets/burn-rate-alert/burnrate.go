// Package burnratealert decides SLO-based alerts by burn rate, after the Google SRE Workbook,
// "Alerting on SLOs".
//
// The error budget is 1 - SLO. The burn rate is the error ratio divided by the budget: 1 spends
// exactly the whole budget over the SLO period, 14.4 spends 2% of a 30-day budget in an hour.
// Each rule pairs a long window with a short one (1/12 as long); it fires only when both are over
// its burn rate, so a page waits for real budget loss and stops soon after the errors stop.
//
// Ratios holds the error ratio over each window, read from Prometheus recording rules such as
// job:slo_errors_per_request:ratio_rate1h in burn-rate-rules.yml.
package burnratealert

// PeriodHours is the SLO period the rules assume: 30 days.
const PeriodHours = 30 * 24

// Ratios is the error ratio (bad / all requests) over each window.
type Ratios struct {
	R5m, R30m, R1h, R6h, R3d float64
}

// Severity of a decision; the zero value means no alert.
type Severity string

const (
	None   Severity = ""
	Page   Severity = "page"
	Ticket Severity = "ticket"
)

// Rule fires when the error ratio over both of its windows burns faster than BurnRate.
type Rule struct {
	Long, Short func(Ratios) float64
	BurnRate    float64
	Severity    Severity
}

// Rules are the Workbook's recommended pairs: 2% of the budget in 1 h and 5% in 6 h page, 10% in
// 3 days opens a ticket.
var Rules = []Rule{
	{func(r Ratios) float64 { return r.R1h }, func(r Ratios) float64 { return r.R5m }, 14.4, Page},
	{func(r Ratios) float64 { return r.R6h }, func(r Ratios) float64 { return r.R30m }, 6, Page},
	{func(r Ratios) float64 { return r.R3d }, func(r Ratios) float64 { return r.R6h }, 1, Ticket},
}

// BurnRate is how fast errorRatio spends the budget of slo.
func BurnRate(errorRatio, slo float64) float64 { return errorRatio / (1 - slo) }

// BudgetSpent is the share of the period's budget that burnRate spends in hours.
func BudgetSpent(burnRate, hours float64) float64 { return burnRate * hours / PeriodHours }

// Decide returns the most severe rule whose two windows are both over its burn rate.
func Decide(r Ratios, slo float64) Severity {
	out := None
	for _, rule := range Rules {
		if BurnRate(rule.Long(r), slo) > rule.BurnRate && BurnRate(rule.Short(r), slo) > rule.BurnRate {
			if rule.Severity == Page {
				return Page
			}
			out = rule.Severity
		}
	}
	return out
}
