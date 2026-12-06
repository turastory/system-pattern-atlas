// Package featureflag evaluates feature flags inside the service process. A Rule says whether a
// flag is on, for which users and for what share of the rest; a Client keeps the last rules it
// fetched from the flag service and evaluates them in memory, so a request never waits on the
// network and an outage of the flag service leaves the last known rules in force.
//
// The share is sticky: a user's bucket comes from a hash of the flag key, a salt and the user
// ID, so the same user gets the same answer on every request and every restart, and raising the
// percentage only adds users. The recorded runs on this page use this package in the service.
package featureflag

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"slices"
	"sync/atomic"
	"time"
)

// Buckets is the number of buckets a percentage is cut into: 0.01 % each.
const Buckets = 10_000

// Rule is one flag's configuration as the flag service hands it out.
type Rule struct {
	Enabled bool     `json:"enabled"` // false is the kill switch: off for everyone
	Users   []string `json:"users"`   // always on for these user IDs (targeting)
	Percent float64  `json:"percent"` // share of the other users, 0 to 100
	Salt    string   `json:"salt"`    // changing it reshuffles who is in the share
}

// Bucket places a user in [0, Buckets) for one flag. It depends only on its arguments.
func Bucket(flagKey, salt, userID string) int {
	sum := sha256.Sum256([]byte(flagKey + "." + salt + "." + userID))
	return int(binary.BigEndian.Uint32(sum[:4]) % Buckets)
}

// IsOn evaluates the rule for one user. A request without a user ID gets no share: there is
// nothing stable to hash, and a coin flip would change the answer on every request.
func (r Rule) IsOn(flagKey, userID string) bool {
	if !r.Enabled {
		return false
	}
	if slices.Contains(r.Users, userID) {
		return true
	}
	if userID == "" {
		return false
	}
	return float64(Bucket(flagKey, r.Salt, userID)) < r.Percent*Buckets/100
}

// Fetch returns every flag's rule, e.g. from GET /rules on the flag service.
type Fetch func(ctx context.Context) (map[string]Rule, error)

// Client evaluates flags from the last rules it fetched. The zero value knows no flags.
type Client struct {
	rules atomic.Pointer[map[string]Rule]
}

// Refresh fetches the rules once. On error it keeps the rules it already has.
func (c *Client) Refresh(ctx context.Context, fetch Fetch) error {
	rules, err := fetch(ctx)
	if err != nil {
		return err
	}
	c.rules.Store(&rules)
	return nil
}

// Poll refreshes every interval until ctx ends. A failed refresh is reported to onError and
// the previous rules stay in force.
func (c *Client) Poll(ctx context.Context, interval time.Duration, fetch Fetch, onError func(error)) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := c.Refresh(ctx, fetch); err != nil && onError != nil {
				onError(err)
			}
		}
	}
}

// IsOn evaluates flagKey for userID in memory. An unknown flag, or no rules yet, gives
// fallback: the value the code would run with if the flag service had never answered.
func (c *Client) IsOn(flagKey, userID string, fallback bool) bool {
	rules := c.rules.Load()
	if rules == nil {
		return fallback
	}
	rule, ok := (*rules)[flagKey]
	if !ok {
		return fallback
	}
	return rule.IsOn(flagKey, userID)
}
