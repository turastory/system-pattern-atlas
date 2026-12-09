// Package snowflake runs a constructed fleet of servers through the same stream of changes under
// four ways of running it. Same model as fleet.ts in this folder; a seed gives the same run every
// time.
//
// The declared state of a server is its base image plus its recipe: Keys holds RecipeKeys keys
// that the recipe (Puppet, Chef, a Kubernetes manifest) sets, and the rest come from the base
// image and no tool watches them. Each event is either a planned change to a recipe key, which is
// recorded, or a hotfix someone types into one server, which is not.
//
//   - Hand: every change is typed into each server; a planned change misses a server with
//     probability MissShare.
//   - Sync: a tool applies planned changes everywhere and re-applies the recipe every SyncEvery
//     events, so it reverts hotfixes to recipe keys but not to the other keys.
//   - Phoenix: Sync plus each server is rebuilt from the base image and recipe every
//     RebuildEvery events, the servers staggered two events apart.
//   - Immutable: no one changes a running server; every change, a hotfix too, goes into the
//     definition and every server is replaced with a new one built from it.
//
// Snowflake Server and Phoenix Server: https://martinfowler.com/bliki/SnowflakeServer.html,
// https://martinfowler.com/bliki/PhoenixServer.html. Configuration Synchronization and Immutable
// Server (Kief Morris): https://martinfowler.com/bliki/ConfigurationSynchronization.html,
// https://martinfowler.com/bliki/ImmutableServer.html
package snowflake

import (
	"fmt"
	"math/bits"
)

// Rng is mulberry32, a small seeded generator (the same as the site's TypeScript model).
type Rng struct{ state uint32 }

// NewRng seeds a generator.
func NewRng(seed uint32) *Rng { return &Rng{state: seed} }

// Next returns a number in [0, 1).
func (r *Rng) Next() float64 {
	r.state += 0x6d2b79f5
	t := r.state
	t = (t ^ (t >> 15)) * (t | 1)
	t ^= t + (t^(t>>7))*(t|61)
	return float64(t^(t>>14)) / 4294967296
}

// Keys are constructed server settings: the recipe's keys first, then the base image's.
var Keys = []string{
	"app.version", "nginx.version", "nginx.worker_processes", "tls.ciphers",
	"log.level", "ntp.server", "users.deploy", "openssl.version",
	"kernel.somaxconn", "libxml2.version", "etc.hosts", "swap",
}

// RecipeKeys is how many of Keys the recipe sets.
const RecipeKeys = 8

// Strategy is a way of running the fleet.
type Strategy string

const (
	Hand      Strategy = "hand"
	Sync      Strategy = "sync"
	Phoenix   Strategy = "phoenix"
	Immutable Strategy = "immutable"
)

// Strategies in the order the story tells them.
var Strategies = []Strategy{Hand, Sync, Phoenix, Immutable}

// Config of a run.
type Config struct {
	Seed         uint32
	Servers      int
	Events       int
	PlannedShare float64 // share of events that are planned changes; the rest are hotfixes
	MissShare    float64 // Hand: chance a planned change is not typed into a given server
	SyncEvery    int     // Sync, Phoenix: the recipe is re-applied after every SyncEvery events
	RebuildEvery int     // Phoenix: every server is rebuilt once per RebuildEvery events
}

// Base is the configuration of the recorded runs.
var Base = Config{Seed: 1, Servers: 8, Events: 48, PlannedShare: 0.5, MissShare: 0.1, SyncEvery: 4, RebuildEvery: 16}

// Event is a planned change to a recipe key or a hotfix to one server.
type Event struct {
	Planned bool
	Key     int
	Server  int    // hotfix only
	Missed  []bool // planned only
}

// Events draws the change stream once per seed so every strategy gets the same events.
func Events(c Config) []Event {
	rng := NewRng(c.Seed)
	out := make([]Event, 0, c.Events)
	for t := 0; t < c.Events; t++ {
		if rng.Next() < c.PlannedShare {
			key := int(rng.Next() * RecipeKeys)
			missed := make([]bool, c.Servers)
			for s := range missed {
				missed[s] = rng.Next() < c.MissShare
			}
			out = append(out, Event{Planned: true, Key: key, Missed: missed})
		} else {
			server := int(rng.Next() * float64(c.Servers))
			key := int(rng.Next() * float64(len(Keys)))
			out = append(out, Event{Server: server, Key: key})
		}
	}
	return out
}

// DriftMask has bit k set when key k of live differs from declared.
func DriftMask(declared, live []int) uint32 {
	var mask uint32
	for k := range declared {
		if declared[k] != live[k] {
			mask |= 1 << k
		}
	}
	return mask
}

// Frame is the fleet after one event.
type Frame struct {
	Masks    []uint32 // per server, keys that differ from the declared state
	Distinct int      // distinct whole configurations across the fleet
	Drifted  int      // servers whose configuration differs from the declared state
	Cells    int      // keys that differ from the declared state, summed over the fleet
}

// Rebuild is what replacing a server that fails after the last event takes, per server.
type Rebuild struct {
	Steps       int   // steps to build the replacement
	IsAutomated bool  // whether those steps run from a definition or are typed in by hand
	Differs     []int // per server, keys where its replacement would differ from it
	Unrecorded  []int // per server, keys holding a hotfix nobody recorded
}

// Report of one run.
type Report struct {
	Strategy Strategy
	Frames   []Frame // Frames[0] is before the first event, Frames[t] after event t
	Planned  int
	Hotfixes int
	Missed   int // Hand: planned changes that never reached a server, counted per server
	Reverted int // values the recipe put back when it was re-applied
	Rebuilt  int // servers built from the definition after the start
	Rebuild  Rebuild
}

func frame(declared []int, fleet [][]int) Frame {
	f := Frame{Masks: make([]uint32, len(fleet))}
	seen := map[string]bool{}
	for s, cfg := range fleet {
		m := DriftMask(declared, cfg)
		f.Masks[s] = m
		if m != 0 {
			f.Drifted++
		}
		f.Cells += bits.OnesCount32(m)
		seen[fmt.Sprint(cfg)] = true
	}
	f.Distinct = len(seen)
	return f
}

// Run runs the change stream against a fleet under one strategy.
func Run(c Config, strategy Strategy) Report {
	declared := make([]int, len(Keys))
	fleet := make([][]int, c.Servers)
	for s := range fleet {
		fleet[s] = append([]int(nil), declared...)
	}
	r := Report{Strategy: strategy, Frames: []Frame{frame(declared, fleet)}}
	replaceAll := func() {
		for s := range fleet {
			fleet[s] = append([]int(nil), declared...)
		}
		r.Rebuilt += c.Servers
	}
	for t, e := range Events(c) {
		// Values are unique per event: a planned change records t+1, a hotfix leaves -(t+1).
		if e.Planned {
			r.Planned++
			declared[e.Key] = t + 1
			if strategy == Immutable {
				replaceAll()
			} else {
				for s := range fleet {
					if strategy == Hand && e.Missed[s] {
						r.Missed++
					} else {
						fleet[s][e.Key] = t + 1
					}
				}
			}
		} else {
			r.Hotfixes++
			if strategy == Immutable {
				declared[e.Key] = -(t + 1)
				replaceAll()
			} else {
				fleet[e.Server][e.Key] = -(t + 1)
			}
		}
		if (strategy == Sync || strategy == Phoenix) && (t+1)%c.SyncEvery == 0 {
			for _, cfg := range fleet {
				for k := 0; k < RecipeKeys; k++ {
					if cfg[k] != declared[k] {
						cfg[k] = declared[k]
						r.Reverted++
					}
				}
			}
		}
		if strategy == Phoenix {
			for s := range fleet {
				if (t+1+2*s)%c.RebuildEvery == 0 {
					fleet[s] = append([]int(nil), declared...)
					r.Rebuilt++
				}
			}
		}
		r.Frames = append(r.Frames, frame(declared, fleet))
	}
	r.Rebuild = Rebuild{Steps: 1, IsAutomated: strategy != Hand}
	if strategy == Hand {
		// By hand, the replacement replays every recorded change.
		r.Rebuild.Steps = r.Planned
	}
	for _, cfg := range fleet {
		r.Rebuild.Differs = append(r.Rebuild.Differs, bits.OnesCount32(DriftMask(declared, cfg)))
		n := 0
		for k, v := range cfg {
			if v < 0 && v != declared[k] {
				n++
			}
		}
		r.Rebuild.Unrecorded = append(r.Rebuild.Unrecorded, n)
	}
	return r
}
