// Package severity classifies an incident under PagerDuty's published SEV levels and turns the
// level into the Alertmanager `severity` label that alertmanager.yml routes on.
//
// PagerDuty, Severity Levels:
// https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels
// The levels are described in words; these rules are one reading of them, with "majority of
// customers" taken as more than half (Majority). PagerDuty asks teams to make their own
// definitions specific and metric driven.
package severity

import "fmt"

// Impact is what happened to customers.
type Impact string

const (
	Down         Impact = "down"          // a customer-facing service is unavailable
	CoreImpaired Impact = "core-impaired" // a core function is significantly impaired
	Partial      Impact = "partial"       // a function is partly lost, with a workaround
	Degraded     Impact = "degraded"      // usable but slower
	NoRedundancy Impact = "no-redundancy" // no customer impact, one more failure is an outage
	Host         Impact = "host"          // one host out of a cluster
	Cosmetic     Impact = "cosmetic"      // no effect on using the product
)

// Facts describe one incident.
type Facts struct {
	Impact        Impact
	AffectedShare float64 // 0 to 1
	DataExposed   bool
	SLABreached   bool
}

// Majority is the share above which "many customers" become "most customers".
const Majority = 0.5

// Level returns the PagerDuty SEV level, 1 (most severe) to 5.
func Level(f Facts) int {
	blocksUse := f.Impact == Down || f.Impact == CoreImpaired
	switch {
	case f.DataExposed:
		return 1
	case blocksUse && f.AffectedShare > Majority && f.SLABreached:
		return 1
	case blocksUse && f.AffectedShare > Majority:
		return 2
	case f.Impact == NoRedundancy:
		return 3
	case (blocksUse || f.Impact == Partial) && f.AffectedShare > 0:
		return 3
	case f.Impact == Cosmetic:
		return 5
	default:
		return 4
	}
}

// LevelForRange classifies both ends of an uncertain share and keeps the more severe level:
// if you are unsure which level an incident is, treat it as the higher one.
func LevelForRange(f Facts, low, high float64) int {
	f.AffectedShare = low
	a := Level(f)
	f.AffectedShare = high
	return min(a, Level(f))
}

// Label is the Alertmanager label value for a level, e.g. "sev2".
func Label(level int) string { return fmt.Sprintf("sev%d", level) }

// Receivers lists who alertmanager.yml notifies for a level, in route order.
func Receivers(level int) []string {
	switch {
	case level <= 2:
		return []string{"incident-commander", "service-oncall-high"}
	case level == 3:
		return []string{"service-oncall-high"}
	case level == 4:
		return []string{"service-oncall-low"}
	default:
		return []string{"ticket"}
	}
}
