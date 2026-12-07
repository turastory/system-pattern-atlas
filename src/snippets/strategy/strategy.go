// Package strategy picks a backoff policy by name from the config. Each policy is a type behind
// the Policy interface; PolicyFunc lets a plain function be a policy too, the way sort.Interface
// and slices.SortFunc take the ordering as an interface or a func value.
package strategy

import (
	"errors"
	"fmt"
	"time"
)

// Policy is one way of spacing retries.
type Policy interface {
	// Delay returns the wait before retry number attempt (1 for the first retry).
	Delay(attempt int) time.Duration
}

// PolicyFunc is a function that is a Policy.
type PolicyFunc func(attempt int) time.Duration

func (f PolicyFunc) Delay(attempt int) time.Duration { return f(attempt) }

// Config is the retry section of the service config.
type Config struct {
	Policy string
	Base   time.Duration
	Step   time.Duration
	Factor int
	Max    time.Duration
}

type constant struct{ base time.Duration }

func (c constant) Delay(int) time.Duration { return c.base }

type exponential struct {
	base, max time.Duration
	factor    int
}

func (e exponential) Delay(attempt int) time.Duration {
	d := e.base
	for i := 1; i < attempt && d < e.max; i++ {
		d *= time.Duration(e.factor)
	}
	return min(d, e.max)
}

// builders maps a policy name in the config to the code that checks the config and builds it.
var builders = map[string]func(Config) (Policy, error){
	"constant": func(c Config) (Policy, error) { return constant{c.Base}, nil },
	"linear": func(c Config) (Policy, error) {
		if c.Step <= 0 {
			return nil, errors.New("linear: step must be positive")
		}
		return PolicyFunc(func(attempt int) time.Duration {
			return min(c.Base+time.Duration(attempt-1)*c.Step, c.Max)
		}), nil
	},
	"exponential": func(c Config) (Policy, error) {
		if c.Factor < 2 {
			return nil, errors.New("exponential: factor must be at least 2")
		}
		return exponential{c.Base, c.Max, c.Factor}, nil
	},
}

// FromConfig builds the policy the config names; an unknown name fails at startup.
func FromConfig(c Config) (Policy, error) {
	build, ok := builders[c.Policy]
	if !ok {
		return nil, fmt.Errorf("unknown backoff policy %q", c.Policy)
	}
	if c.Base <= 0 || c.Max < c.Base {
		return nil, fmt.Errorf("%s: base must be positive and max at least base", c.Policy)
	}
	return build(c)
}

// Retry calls op up to attempts times and sleeps between calls as the policy says.
func Retry(policy Policy, attempts int, sleep func(time.Duration), op func() error) error {
	var err error
	for attempt := 0; attempt < attempts; attempt++ {
		if attempt > 0 {
			sleep(policy.Delay(attempt))
		}
		if err = op(); err == nil {
			return nil
		}
	}
	return err
}
