package partition

import (
	"slices"
	"testing"
	"time"
)

func TestOfMatchesTheTypeScriptHash(t *testing.T) {
	if got := Of("song:7", 4); got != 3 {
		t.Fatalf("Of(song:7, 4) = %d, want 3", got)
	}
}

func TestShardKeysSpreadAHotKey(t *testing.T) {
	seen := map[int]bool{}
	for _, key := range AllShardKeys("song:7", 8) {
		seen[Of(key, 4)] = true
	}
	if len(seen) != 4 {
		t.Fatalf("8 suffixes reach %d of 4 partitions", len(seen))
	}
	if !slices.Contains(AllShardKeys("song:7", 8), RandomShardKey("song:7", 8)) {
		t.Fatal("random shard key outside the suffix range")
	}
	if CalculatedShardKey("2014-07-09", "order-17", 200) != CalculatedShardKey("2014-07-09", "order-17", 200) {
		t.Fatal("calculated suffix changed")
	}
}

func TestAdaptiveLimits(t *testing.T) {
	got := AdaptiveLimits(100, []float64{50, 50, 50, 150}, Adaptive{TableLimit: 400, PartitionMax: 1000})
	if !slices.Equal(got, []float64{100, 100, 100, 150}) {
		t.Fatalf("DynamoDB example: %v", got)
	}
	got = AdaptiveLimits(100, []float64{25, 25, 25, 325}, Adaptive{TableLimit: 400, PartitionMax: 250})
	if !slices.Equal(got, []float64{100, 100, 100, 250}) {
		t.Fatalf("partition max: %v", got)
	}
	got = AdaptiveLimits(100, []float64{50, 50, 50, 300}, Adaptive{TableLimit: 400, PartitionMax: 1000})
	if !slices.Equal(got, []float64{100, 100, 100, 100}) {
		t.Fatalf("over table limit: %v", got)
	}
}

func TestLimiterThrottlesOnlyTheHotPartition(t *testing.T) {
	start := time.Unix(0, 0)
	l := NewLimiter(2, 100, 200*time.Millisecond, start)
	served := [2]int{}
	for ms := 0; ms < 1000; ms += 5 {
		now := start.Add(time.Duration(ms) * time.Millisecond)
		if l.Allow(0, now) {
			served[0]++
		}
		if ms%10 == 0 && l.Allow(1, now) {
			served[1]++
		}
	}
	if served[0] > 120 || served[1] != 100 {
		t.Fatalf("served %v", served)
	}
}
