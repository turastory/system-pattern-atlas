package shufflesharding

import (
	"context"
	"errors"
	"fmt"
	"math"
	"reflect"
	"testing"
)

var workers = []string{"w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8"}

func TestDealHandMatchesTypeScript(t *testing.T) {
	cases := []struct {
		id   string
		size int
		want []string
	}{
		{"customer-1", 2, []string{"w7", "w8"}},
		{"customer-2", 2, []string{"w3", "w8"}},
		{"customer-3", 4, []string{"w5", "w4", "w1", "w2"}},
	}
	for _, c := range cases {
		got, err := DealHand(c.id, workers, c.size, "atlas")
		if err != nil || !reflect.DeepEqual(got, c.want) {
			t.Errorf("DealHand(%q, %d) = %v, %v; want %v", c.id, c.size, got, err, c.want)
		}
	}
	servers := make([]int, 2048)
	for i := range servers {
		servers[i] = i
	}
	got, _ := DealHand("example.com", servers, 4, "atlas")
	if want := []int{185, 1103, 502, 1486}; !reflect.DeepEqual(got, want) {
		t.Errorf("DealHand(example.com) = %v, want %v", got, want)
	}
	if _, err := DealHand("c", workers, 9, "atlas"); err == nil {
		t.Error("DealHand with handSize 9 of 8 workers did not fail")
	}
}

func TestDealHandIsStableAndDistinct(t *testing.T) {
	for i := 0; i < 200; i++ {
		id := fmt.Sprintf("c%d", i)
		first, _ := DealHand(id, workers, 3, "atlas")
		again, _ := DealHand(id, workers, 3, "atlas")
		if !reflect.DeepEqual(first, again) {
			t.Fatalf("%s: %v then %v", id, first, again)
		}
		seen := map[string]bool{}
		for _, w := range first {
			if seen[w] {
				t.Fatalf("%s: %v repeats %s", id, first, w)
			}
			seen[w] = true
		}
	}
}

func TestTryHand(t *testing.T) {
	down := map[string]bool{"w3": true}
	call := func(_ context.Context, w string) (string, error) {
		if down[w] {
			return "", fmt.Errorf("%s down", w)
		}
		return "ok from " + w, nil
	}
	worker, result, err := TryHand(context.Background(), []string{"w3", "w6"}, 0, call)
	if err != nil || worker != "w6" || result != "ok from w6" {
		t.Errorf("TryHand = %q, %q, %v; want w6", worker, result, err)
	}
	down["w6"] = true
	_, _, err = TryHand(context.Background(), []string{"w3", "w6"}, 0, call)
	if !errors.Is(err, ErrShardUnavailable) {
		t.Errorf("TryHand with every worker down = %v, want ErrShardUnavailable", err)
	}
}

func TestCombinatorics(t *testing.T) {
	for _, c := range []struct {
		n, k int64
		want string
	}{
		{8, 2, "28"},              // AWS Builders' Library: 28 shuffle shards of 2 out of 8
		{8, 4, "70"},              // hands of 4 out of 8
		{2048, 4, "730862190080"}, // Route 53: about 730 billion
		{50, 4, "230300"},         // Grafana Mimir: about 230,000
	} {
		if got := Combinations(c.n, c.k).String(); got != c.want {
			t.Errorf("Combinations(%d, %d) = %s, want %s", c.n, c.k, got, c.want)
		}
	}
	// Grafana Mimir: 71%, 26%, 2.7%, 0.08%, 0.0004% for 4 of 50 partitions.
	want := []float64{0.7086, 0.2637, 0.02696, 0.000799, 0.00000434}
	for j, p := range OverlapProbabilities(50, 4) {
		if math.Abs(p-want[j])/want[j] > 0.001 {
			t.Errorf("share %d of 4: %v, want about %v", j, p, want[j])
		}
	}
}
