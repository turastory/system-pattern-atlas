package severity

import (
	"reflect"
	"testing"
)

func TestLevel(t *testing.T) {
	cases := []struct {
		name string
		f    Facts
		want int
	}{
		{"customer data exposed", Facts{Impact: Partial, AffectedShare: 0.01, DataExposed: true}, 1},
		{"most users blocked past the SLA", Facts{Impact: CoreImpaired, AffectedShare: 0.6, SLABreached: true}, 1},
		{"web app down for everyone", Facts{Impact: Down, AffectedShare: 1}, 2},
		{"login down for a tenth", Facts{Impact: Down, AffectedShare: 0.1}, 3},
		{"no redundancy left", Facts{Impact: NoRedundancy}, 3},
		{"slow but usable", Facts{Impact: Degraded, AffectedShare: 1}, 4},
		{"one host down", Facts{Impact: Host}, 4},
		{"logo out of place", Facts{Impact: Cosmetic, AffectedShare: 1}, 5},
	}
	for _, c := range cases {
		if got := Level(c.f); got != c.want {
			t.Errorf("%s: Level = %d, want %d", c.name, got, c.want)
		}
	}
}

func TestLevelForRangeTakesTheHigherLevel(t *testing.T) {
	f := Facts{Impact: Down}
	if got := LevelForRange(f, 0.3, 0.6); got != 2 {
		t.Fatalf("LevelForRange(30%%..60%%) = %d, want 2", got)
	}
	if got := LevelForRange(f, 0.1, 0.4); got != 3 {
		t.Fatalf("LevelForRange(10%%..40%%) = %d, want 3", got)
	}
}

func TestReceiversMatchAlertmanagerRoutes(t *testing.T) {
	// The same lists `amtool config routes test severity=sevN` printed for alertmanager.yml.
	want := map[int][]string{
		1: {"incident-commander", "service-oncall-high"},
		2: {"incident-commander", "service-oncall-high"},
		3: {"service-oncall-high"},
		4: {"service-oncall-low"},
		5: {"ticket"},
	}
	for level, receivers := range want {
		if got := Receivers(level); !reflect.DeepEqual(got, receivers) {
			t.Errorf("Receivers(%d) = %v, want %v", level, got, receivers)
		}
		if Label(level) != "sev"+string(rune('0'+level)) {
			t.Errorf("Label(%d) = %s", level, Label(level))
		}
	}
}
