package distmonolith

import (
	"fmt"
	"os"
	"slices"
	"testing"
)

// The run the entry quotes: 200 changes, 40% of them contract changes, each other service
// reading a changed field with probability 0.4; 10,000 orders with a 1% failure rate per call.
const (
	seed          = 2020
	changeCount   = 200
	contractShare = 0.4
	readShare     = 0.4
	requests      = 10_000
	failRate      = 0.01
)

func TestInternalChangeShipsOneService(t *testing.T) {
	c := Change{Owner: Payment}
	for _, shape := range []Shape{DistributedMonolith, Bounded} {
		plan := shape.PlanChange(c)
		if !slices.Equal(plan.Touched, []string{Payment}) || len(plan.Releases) != 1 {
			t.Fatalf("%s: %+v", shape.Name, plan)
		}
	}
}

func TestContractChangeInSharedModelShipsEveryServiceTogether(t *testing.T) {
	plan := DistributedMonolith.PlanChange(Change{Owner: Payment, IsContract: true, Readers: []string{Order}})
	if len(plan.Touched) != len(Services) {
		t.Fatalf("touched %v", plan.Touched)
	}
	if len(plan.Releases) != 1 || len(plan.Releases[0]) != len(Services) {
		t.Fatalf("releases %v", plan.Releases)
	}
}

func TestBoundedContractChangeExpandsThenContracts(t *testing.T) {
	plan := Bounded.PlanChange(Change{Owner: Payment, IsContract: true, Readers: []string{Order, Notify}})
	want := []Release{{Payment}, {Order}, {Notify}, {Payment}}
	if !slices.EqualFunc(plan.Releases, want, slices.Equal) {
		t.Fatalf("releases %v, want %v", plan.Releases, want)
	}
	if !slices.Equal(plan.Touched, []string{Payment, Order, Notify}) {
		t.Fatalf("touched %v", plan.Touched)
	}
}

func TestSeededChangeCosts(t *testing.T) {
	changes := GenerateChanges(seed, changeCount, contractShare, readShare)
	monolith := DistributedMonolith.Cost(changes)
	bounded := Bounded.Cost(changes)
	if monolith != (ChangeCost{Changes: 200, Touched: 548, Deploys: 548, Releases: 200, LockstepReleases: 87, MaxRelease: 5}) {
		t.Fatalf("monolith %+v", monolith)
	}
	if bounded != (ChangeCost{Changes: 200, Touched: 346, Deploys: 419, Releases: 419, LockstepReleases: 0, MaxRelease: 1}) {
		t.Fatalf("bounded %+v", bounded)
	}
}

func TestSeededTraffic(t *testing.T) {
	cases := []struct {
		shape Shape
		down  string
		want  Traffic
	}{
		{DistributedMonolith, "", Traffic{Requests: 10_000, Accepted: 9_510, Failed: 490}},
		{Bounded, "", Traffic{Requests: 10_000, Accepted: 9_701, Failed: 299, Deferred: 191}},
		{DistributedMonolith, Notify, Traffic{Requests: 10_000, Accepted: 0, Failed: 10_000}},
		{Bounded, Notify, Traffic{Requests: 10_000, Accepted: 9_701, Failed: 299, Deferred: 9_803}},
	}
	for _, tc := range cases {
		if got := tc.shape.Serve(seed, requests, failRate, tc.down); got != tc.want {
			t.Errorf("%s down=%q: got %+v, want %+v", tc.shape.Name, tc.down, got, tc.want)
		}
	}
}

// TestRecord prints the numbers results.tsv keeps (research/verify/distributed-monolith/run.sh).
func TestRecord(t *testing.T) {
	if os.Getenv("DM_RECORD") == "" {
		t.Skip("set DM_RECORD=1 to print the recorded numbers")
	}
	changes := GenerateChanges(seed, changeCount, contractShare, readShare)
	contracts := 0
	for _, c := range changes {
		if c.IsContract {
			contracts++
		}
	}
	fmt.Printf("RECORD dm_params\tseed=%d changes=%d contract_changes=%d read_share=%.1f requests=%d fail_rate=%.2f\n",
		seed, changeCount, contracts, readShare, requests, failRate)
	for _, shape := range []Shape{DistributedMonolith, Bounded} {
		cost := shape.Cost(changes)
		fmt.Printf("RECORD dm_change_%s\tmean_touched=%.2f deploys=%d releases=%d lockstep_releases=%d max_release=%d\n",
			shape.Name, cost.MeanTouched(), cost.Deploys, cost.Releases, cost.LockstepReleases, cost.MaxRelease)
		for _, down := range []string{"", Notify} {
			traffic := shape.Serve(seed, requests, failRate, down)
			label := "none"
			if down != "" {
				label = down
			}
			fmt.Printf("RECORD dm_traffic_%s_down_%s\taccepted=%d failed=%d deferred=%d accepted_pct=%.2f\n",
				shape.Name, label, traffic.Accepted, traffic.Failed, traffic.Deferred, 100*traffic.AcceptedShare())
		}
	}
}
