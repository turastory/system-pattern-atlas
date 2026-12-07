package oncall

import (
	"testing"
	"time"
)

func mustLoad(t *testing.T, name string) *time.Location {
	t.Helper()
	loc, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

func TestFollowTheSunNeverPagesAtNight(t *testing.T) {
	seoul := Site{Name: "seoul", Location: mustLoad(t, "Asia/Seoul"), People: []string{"A1", "A2"}}
	saoPaulo := Site{Name: "sao-paulo", Location: mustLoad(t, "America/Sao_Paulo"), People: []string{"B1", "B2"}}
	epoch := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	r := Rotation{Sites: []Site{seoul, saoPaulo}, HandoffDays: 7, DayStart: 9, Epoch: epoch}
	for h := 0; h < 24*14; h++ {
		at := epoch.Add(time.Duration(h) * time.Hour)
		_, site, err := r.OnCallAt(at)
		if err != nil {
			t.Fatal(err)
		}
		if IsNight(at, site.Location) {
			t.Fatalf("%s paged at night at %s", site.Name, at.In(site.Location))
		}
	}
}

func TestSingleSiteHandsOverWeekly(t *testing.T) {
	seoul := Site{Name: "seoul", Location: mustLoad(t, "Asia/Seoul"), People: []string{"A1", "A2", "A3"}}
	epoch := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	r := Rotation{Sites: []Site{seoul}, HandoffDays: 7, DayStart: 9, Epoch: epoch}
	for day, want := range map[int]string{0: "A1", 6: "A1", 7: "A2", 14: "A3", 21: "A1"} {
		got, _, _ := r.OnCallAt(epoch.Add(time.Duration(day)*24*time.Hour + time.Hour))
		if got != want {
			t.Errorf("day %d: %s, want %s", day, got, want)
		}
	}
}

func TestOverBudgetCountsPagesPerShift(t *testing.T) {
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	pages := []time.Time{start.Add(time.Hour), start.Add(2 * time.Hour), start.Add(3 * time.Hour), start.Add(13 * time.Hour)}
	over := OverBudget(pages, start)
	if len(over) != 1 || !over[0].Equal(start) {
		t.Fatalf("over %v", over)
	}
}
