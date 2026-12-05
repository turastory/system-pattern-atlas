// Package zonespread checks how a set of replicas survives the loss of one zone.
//
// Kubernetes nodes carry their zone in the label topology.kubernetes.io/zone. ByZone counts
// replicas per zone from that label, and WorstLoss says which zone holds the most replicas and how
// many would be left without it. A deployment that keeps fewer than `need` after its worst zone
// loss is not ready for that loss without new capacity.
// https://kubernetes.io/docs/setup/best-practices/multiple-zones/
package zonespread

import "sort"

// ZoneLabel is the well-known node label that holds the zone.
const ZoneLabel = "topology.kubernetes.io/zone"

// Replica is one running replica and the labels of the node it runs on.
type Replica struct {
	Name       string
	NodeLabels map[string]string
}

// ZoneCount is the number of replicas in one zone.
type ZoneCount struct {
	Zone     string
	Replicas int
}

// ByZone counts replicas per zone, sorted by zone name. Replicas on nodes without the label count
// under the empty zone.
func ByZone(replicas []Replica) []ZoneCount {
	counts := map[string]int{}
	for _, r := range replicas {
		counts[r.NodeLabels[ZoneLabel]]++
	}
	out := make([]ZoneCount, 0, len(counts))
	for zone, n := range counts {
		out = append(out, ZoneCount{Zone: zone, Replicas: n})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Zone < out[j].Zone })
	return out
}

// WorstLoss returns the zone with the most replicas and how many replicas remain without it.
func WorstLoss(counts []ZoneCount) (zone string, left int) {
	total, most := 0, -1
	for _, c := range counts {
		total += c.Replicas
		if c.Replicas > most {
			zone, most = c.Zone, c.Replicas
		}
	}
	if most < 0 {
		return "", 0
	}
	return zone, total - most
}

// SurvivesZoneLoss reports whether at least need replicas remain after the worst zone loss.
func SurvivesZoneLoss(replicas []Replica, need int) bool {
	_, left := WorstLoss(ByZone(replicas))
	return left >= need
}
