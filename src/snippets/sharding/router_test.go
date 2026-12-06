package sharding

import (
	"context"
	"errors"
	"strconv"
	"testing"
	"time"
)

// Values computed by router.ts for the same keys, so the two snippets agree.
func TestMatchesTheTypeScriptSnippet(t *testing.T) {
	cases := []struct {
		key        string
		hash       uint32
		four, five int
	}{
		{"1", 1428125071, 3, 1},
		{"42", 686566589, 1, 4},
		{"200001", 3806691412, 0, 2},
		{"t-1", 1081932247, 3, 2},
	}
	for _, c := range cases {
		if got := Hash32(c.key); got != c.hash {
			t.Errorf("Hash32(%q) = %d, want %d", c.key, got, c.hash)
		}
		if ShardFor(c.key, 4) != c.four || ShardFor(c.key, 5) != c.five {
			t.Errorf("ShardFor(%q) = %d, %d, want %d, %d", c.key, ShardFor(c.key, 4), ShardFor(c.key, 5), c.four, c.five)
		}
	}
}

func TestModuloMovesMostKeysAndLogicalShardsAFifth(t *testing.T) {
	before := make([]int, 64)
	for i := range before {
		before[i] = i % 4
	}
	// router.ts addDatabase gives the last 12 logical shards to the new database.
	after := append([]int(nil), before...)
	for i := 52; i < 64; i++ {
		after[i] = 4
	}
	modulo, logical := 0, 0
	const n = 20000
	for id := 1; id <= n; id++ {
		key := strconv.Itoa(id)
		if ShardFor(key, 4) != ShardFor(key, 5) {
			modulo++
		}
		if a, b := LogicalShardFor(key, before), LogicalShardFor(key, after); a != b {
			logical++
			if b != 4 {
				t.Fatalf("key %s moved to database %d, not the new one", key, b)
			}
		}
	}
	if float64(modulo)/n < 0.75 {
		t.Errorf("mod N moved %d of %d, want most", modulo, n)
	}
	if frac := float64(logical) / n; frac < 0.15 || frac > 0.23 {
		t.Errorf("logical shards moved %.3f, want about 12/64", frac)
	}
}

func TestScatterWaitsForTheSlowestShard(t *testing.T) {
	start := time.Now()
	lists, err := Scatter(context.Background(), 4, func(ctx context.Context, shard int) ([]int, error) {
		if shard == 2 {
			time.Sleep(30 * time.Millisecond)
		}
		return []int{shard}, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if took := time.Since(start); took < 30*time.Millisecond {
		t.Errorf("returned after %v, before the slow shard", took)
	}
	for shard, list := range lists {
		if len(list) != 1 || list[0] != shard {
			t.Errorf("shard %d returned %v", shard, list)
		}
	}
}

func TestScatterCancelsTheRestWhenOneFails(t *testing.T) {
	boom := errors.New("shard 1 down")
	cancelled := make(chan int, 4)
	_, err := Scatter(context.Background(), 4, func(ctx context.Context, shard int) ([]int, error) {
		if shard == 1 {
			return nil, boom
		}
		select {
		case <-ctx.Done():
			cancelled <- shard
			return nil, ctx.Err()
		case <-time.After(2 * time.Second):
			return []int{shard}, nil
		}
	})
	if !errors.Is(err, boom) && !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want the shard error", err)
	}
	if len(cancelled) != 3 {
		t.Errorf("%d other shards saw the cancel, want 3", len(cancelled))
	}
}
