// Package oncall answers two questions about an on-call rotation: who holds the pager at a
// given moment, and which 12-hour shifts went over the page budget.
package oncall

import (
	"fmt"
	"time"
)

// PageBudgetPerShift is the SRE book's limit: at most two incidents per 12-hour shift.
const PageBudgetPerShift = 2

// Site is one office on the rotation.
type Site struct {
	Name     string
	Location *time.Location
	People   []string
}

// Rotation hands the pager to the next person every HandoffDays. With two sites it follows the
// sun: the first site covers DayStart to DayStart+12h in its local time, the second the rest.
type Rotation struct {
	Sites       []Site
	HandoffDays int
	DayStart    int // local hour
	Epoch       time.Time
}

// OnCallAt returns the person and site holding the pager at t.
func (r Rotation) OnCallAt(t time.Time) (string, Site, error) {
	if len(r.Sites) == 0 {
		return "", Site{}, fmt.Errorf("rotation has no site")
	}
	site := r.Sites[0]
	if len(r.Sites) > 1 {
		hour := t.In(site.Location).Hour()
		if hour < r.DayStart || hour >= r.DayStart+12 {
			site = r.Sites[1]
		}
	}
	if len(site.People) == 0 {
		return "", site, fmt.Errorf("site %s has nobody on its rotation", site.Name)
	}
	turn := int(t.Sub(r.Epoch) / (time.Duration(r.HandoffDays) * 24 * time.Hour))
	return site.People[turn%len(site.People)], site, nil
}

// IsNight says whether t falls between 22:00 and 07:00 at loc.
func IsNight(t time.Time, loc *time.Location) bool {
	h := t.In(loc).Hour()
	return h >= 22 || h < 7
}

// OverBudget returns the start of every 12-hour shift (counted from start) with more pages than
// the budget.
func OverBudget(pages []time.Time, start time.Time) []time.Time {
	counts := map[int]int{}
	for _, p := range pages {
		counts[int(p.Sub(start)/(12*time.Hour))]++
	}
	var over []time.Time
	for shift, n := range counts {
		if n > PageBudgetPerShift {
			over = append(over, start.Add(time.Duration(shift)*12*time.Hour))
		}
	}
	return over
}
