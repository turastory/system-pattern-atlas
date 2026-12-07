// Package failfast checks settings and preconditions where a value enters the program, so a bad
// value stops the start-up with a message naming it instead of failing later in another layer.
// net/url.Parse accepts "hooks.example.com/refund" as a relative path, so Load checks the scheme
// and host itself.
package failfast

import (
	"errors"
	"fmt"
	"math"
	"net/url"
	"strconv"
)

// Config is what the service needs before it takes traffic.
type Config struct {
	RefundWebhook *url.URL
	Pricer        Pricer
}

// Load reads the settings and returns every problem at once, joined with errors.Join.
// In main: if err != nil, print it and call os.Exit(1) before listening.
func Load(getenv func(string) string) (Config, error) {
	var cfg Config
	var problems []error

	raw := getenv("REFUND_WEBHOOK_URL")
	u, err := url.Parse(raw)
	switch {
	case raw == "":
		problems = append(problems, errors.New("REFUND_WEBHOOK_URL is required"))
	case err != nil:
		problems = append(problems, fmt.Errorf("REFUND_WEBHOOK_URL=%q: %w", raw, err))
	case (u.Scheme != "http" && u.Scheme != "https") || u.Host == "":
		problems = append(problems, fmt.Errorf("REFUND_WEBHOOK_URL=%q: want an absolute http(s) URL with a host", raw))
	default:
		cfg.RefundWebhook = u
	}

	if cfg.Pricer, err = NewPricer(getenv("DISCOUNT_RATE")); err != nil {
		problems = append(problems, err)
	}
	return cfg, errors.Join(problems...)
}

// Pricer applies a discount. NewPricer checks the rate once, so Quote never sees a rate
// that would make a price negative.
type Pricer struct {
	rate float64
}

// NewPricer parses DISCOUNT_RATE and checks the precondition that it is a fraction.
func NewPricer(raw string) (Pricer, error) {
	rate, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return Pricer{}, fmt.Errorf("DISCOUNT_RATE=%q: %w", raw, err)
	}
	if rate < 0 || rate >= 1 {
		return Pricer{}, fmt.Errorf("DISCOUNT_RATE=%q: want a fraction in [0, 1), such as 0.15 for 15%%", raw)
	}
	return Pricer{rate: rate}, nil
}

// Quote returns the discounted price in won.
func (p Pricer) Quote(listPrice int) int {
	return int(math.Round(float64(listPrice) * (1 - p.rate)))
}
