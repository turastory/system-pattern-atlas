package featureflag

import (
	"context"
	"errors"
	"fmt"
	"testing"
)

// goldenBucket is Bucket("checkout-v2", "s1", "user-42"); flags.test.ts pins the same number.
const goldenBucket = 6270

func users(n int) []string {
	ids := make([]string, n)
	for i := range ids {
		ids[i] = fmt.Sprintf("user-%d", i)
	}
	return ids
}

func TestBucketIsStableAndSpread(t *testing.T) {
	// The TypeScript version (flags.ts) pins the same value.
	if got := Bucket("checkout-v2", "s1", "user-42"); got != Bucket("checkout-v2", "s1", "user-42") || got != goldenBucket {
		t.Fatalf("Bucket(user-42) = %d, want %d", got, goldenBucket)
	}
	on := 0
	rule := Rule{Enabled: true, Percent: 20, Salt: "s1"}
	for _, id := range users(10_000) {
		if rule.IsOn("checkout-v2", id) {
			on++
		}
	}
	if on < 1_900 || on > 2_100 {
		t.Fatalf("20%% of 10000 users: %d on", on)
	}
}

func TestRaisingThePercentOnlyAddsUsers(t *testing.T) {
	low := Rule{Enabled: true, Percent: 5, Salt: "s1"}
	high := Rule{Enabled: true, Percent: 50, Salt: "s1"}
	for _, id := range users(10_000) {
		if low.IsOn("checkout-v2", id) && !high.IsOn("checkout-v2", id) {
			t.Fatalf("%s was on at 5%% and off at 50%%", id)
		}
	}
}

func TestKillSwitchAndTargeting(t *testing.T) {
	rule := Rule{Enabled: true, Users: []string{"qa-1"}, Percent: 0}
	if !rule.IsOn("checkout-v2", "qa-1") || rule.IsOn("checkout-v2", "user-1") {
		t.Fatal("targeting: only qa-1 should be on")
	}
	rule.Enabled = false
	if rule.IsOn("checkout-v2", "qa-1") {
		t.Fatal("kill switch: off for everyone")
	}
	if (Rule{Enabled: true, Percent: 100}).IsOn("checkout-v2", "") {
		t.Fatal("no user ID, no share")
	}
}

func TestClientKeepsLastRulesWhenTheServiceIsDown(t *testing.T) {
	var c Client
	if !c.IsOn("checkout-v2", "user-1", true) {
		t.Fatal("before any rules the fallback applies")
	}
	up := func(context.Context) (map[string]Rule, error) {
		return map[string]Rule{"checkout-v2": {Enabled: true, Percent: 100}}, nil
	}
	down := func(context.Context) (map[string]Rule, error) { return nil, errors.New("connection refused") }
	if err := c.Refresh(context.Background(), up); err != nil {
		t.Fatal(err)
	}
	if err := c.Refresh(context.Background(), down); err == nil {
		t.Fatal("want the fetch error")
	}
	if !c.IsOn("checkout-v2", "user-1", false) {
		t.Fatal("the last rules stay in force")
	}
	if c.IsOn("unknown", "user-1", false) {
		t.Fatal("an unknown flag gives the fallback")
	}
}
