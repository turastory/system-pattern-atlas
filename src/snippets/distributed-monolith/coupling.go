// Package distmonolith compares two shapes of the same five services: a distributed monolith,
// where every service compiles one shared order model and the order request calls the other
// four synchronously, and bounded services, where each service owns its data and contract and
// only the calls an order needs stay synchronous.
//
// The model is deterministic for a seed. It counts what a change costs (services touched,
// deploys, releases that must ship several services at the same moment) and what an outage
// costs (orders accepted, deliveries left waiting in a queue).
package distmonolith

import "math/rand/v2"

// Service names, in drawing order.
const (
	Order     = "order"
	Payment   = "payment"
	Inventory = "inventory"
	Shipping  = "shipping"
	Notify    = "notify"
)

// Services lists every service of the system.
var Services = []string{Order, Payment, Inventory, Shipping, Notify}

// Shape is one way to split the system.
type Shape struct {
	Name string
	// IsSharedModel is true when every service compiles the same order model package and
	// decodes it strictly, so a field change there only works once every service runs it.
	IsSharedModel bool
	// Sync are the services an order request needs to answer, the entry service included.
	Sync []string
	// Async consume an OrderPlaced event from a queue; a failed delivery waits and is retried.
	Async []string
}

// DistributedMonolith: one shared model, every call on the request path.
var DistributedMonolith = Shape{
	Name:          "distributed-monolith",
	IsSharedModel: true,
	Sync:          []string{Order, Payment, Inventory, Shipping, Notify},
}

// Bounded: each service owns its data and contract; shipping and notify read events.
var Bounded = Shape{
	Name: "bounded",
	Sync: []string{Order, Payment, Inventory},
	// Shipping and notification can happen after the order is accepted.
	Async: []string{Shipping, Notify},
}

// Change is one feature change. A contract change alters a field of the order data that
// Readers (other services) read; an internal change stays inside Owner.
type Change struct {
	Owner      string
	IsContract bool
	Readers    []string
}

// Release is a set of services deployed at the same moment.
type Release []string

// Plan is what a change costs in one shape.
type Plan struct {
	Touched  []string
	Releases []Release
}

// PlanChange returns the services a change touches and the releases that ship it.
//
// In a shared-model shape a contract change edits the shared package, so every service
// rebuilds and all of them ship in one release. In a bounded shape the owner expands its
// contract (old and new field together), each reader moves on its own schedule, then the owner
// contracts: one service per release.
func (s Shape) PlanChange(c Change) Plan {
	if !c.IsContract {
		return Plan{Touched: []string{c.Owner}, Releases: []Release{{c.Owner}}}
	}
	if s.IsSharedModel {
		all := append([]string(nil), Services...)
		return Plan{Touched: all, Releases: []Release{all}}
	}
	if len(c.Readers) == 0 {
		return Plan{Touched: []string{c.Owner}, Releases: []Release{{c.Owner}}}
	}
	touched := append([]string{c.Owner}, c.Readers...)
	releases := []Release{{c.Owner}}
	for _, reader := range c.Readers {
		releases = append(releases, Release{reader})
	}
	releases = append(releases, Release{c.Owner})
	return Plan{Touched: touched, Releases: releases}
}

// GenerateChanges draws n changes: a uniform owner, a contract change with probability
// contractShare, and each other service reading the changed field with probability readShare.
func GenerateChanges(seed uint64, n int, contractShare, readShare float64) []Change {
	rng := rand.New(rand.NewPCG(seed, seed))
	changes := make([]Change, 0, n)
	for range n {
		c := Change{Owner: Services[rng.IntN(len(Services))]}
		c.IsContract = rng.Float64() < contractShare
		for _, other := range Services {
			// Draw for every service so both kinds of change consume the same numbers.
			reads := rng.Float64() < readShare
			if c.IsContract && other != c.Owner && reads {
				c.Readers = append(c.Readers, other)
			}
		}
		changes = append(changes, c)
	}
	return changes
}

// ChangeCost sums the plans of a list of changes.
type ChangeCost struct {
	Changes          int
	Touched          int // services touched, summed over changes
	Deploys          int // service deploys, summed over releases
	Releases         int
	LockstepReleases int // releases that ship more than one service at once
	MaxRelease       int // most services in one release
}

// MeanTouched is the average number of services a change touches.
func (c ChangeCost) MeanTouched() float64 { return float64(c.Touched) / float64(c.Changes) }

// Cost plans every change in s.
func (s Shape) Cost(changes []Change) ChangeCost {
	cost := ChangeCost{Changes: len(changes)}
	for _, c := range changes {
		plan := s.PlanChange(c)
		cost.Touched += len(plan.Touched)
		for _, release := range plan.Releases {
			cost.Releases++
			cost.Deploys += len(release)
			if len(release) > 1 {
				cost.LockstepReleases++
			}
			cost.MaxRelease = max(cost.MaxRelease, len(release))
		}
	}
	return cost
}

// Traffic is the outcome of a run of order requests.
type Traffic struct {
	Requests int
	Accepted int
	Failed   int
	// Deferred counts event deliveries that failed and wait in the queue for a retry.
	Deferred int
}

// AcceptedShare is the share of requests that got an answer.
func (t Traffic) AcceptedShare() float64 { return float64(t.Accepted) / float64(t.Requests) }

// Serve runs requests through s. Each service fails a call independently with probability
// failRate; the service named down fails every call ("" for none). A request fails when any
// synchronous service fails; an async delivery that fails is deferred, not lost.
func (s Shape) Serve(seed uint64, requests int, failRate float64, down string) Traffic {
	rng := rand.New(rand.NewPCG(seed, seed))
	traffic := Traffic{Requests: requests}
	for range requests {
		// One draw per service and request, in a fixed order, so both shapes see the same
		// failures for the same seed.
		failed := map[string]bool{}
		for _, name := range Services {
			failed[name] = rng.Float64() < failRate || name == down
		}
		ok := true
		for _, name := range s.Sync {
			if failed[name] {
				ok = false
			}
		}
		if !ok {
			traffic.Failed++
			continue
		}
		traffic.Accepted++
		for _, name := range s.Async {
			if failed[name] {
				traffic.Deferred++
			}
		}
	}
	return traffic
}
