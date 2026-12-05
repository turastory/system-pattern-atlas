package zonespread

import "testing"

func replicas(zones ...string) []Replica {
	out := make([]Replica, len(zones))
	for i, z := range zones {
		out[i] = Replica{Name: z, NodeLabels: map[string]string{ZoneLabel: z}}
	}
	return out
}

func TestByZoneCountsReplicasPerZone(t *testing.T) {
	got := ByZone(replicas("b", "a", "b", "c", "a", "c"))
	want := []ZoneCount{{"a", 2}, {"b", 2}, {"c", 2}}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("ByZone = %v, want %v", got, want)
		}
	}
}

func TestWorstLossOfOneZoneOfThree(t *testing.T) {
	zone, left := WorstLoss(ByZone(replicas("a", "a", "a", "b", "c")))
	if zone != "a" || left != 2 {
		t.Fatalf("WorstLoss = %s %d, want a 2", zone, left)
	}
}

func TestOneZoneDeploymentDoesNotSurvive(t *testing.T) {
	if SurvivesZoneLoss(replicas("a", "a", "a", "a", "a", "a"), 1) {
		t.Fatal("six replicas in one zone survived its loss")
	}
}

func TestSpreadSurvivesWithEnoughReplicas(t *testing.T) {
	spread := replicas("a", "a", "b", "b", "c", "c")
	if !SurvivesZoneLoss(spread, 4) {
		t.Fatal("2, 2, 2 should keep 4")
	}
	if SurvivesZoneLoss(spread, 5) {
		t.Fatal("2, 2, 2 cannot keep 5")
	}
}
