// Package sharding holds the shard router from router.ts:
//   - ShardFor takes hash(key) mod N, the same hash as router.ts, so both pick the same shard for
//     ASCII keys (Hash32 reads bytes, router.ts reads UTF-16 code units);
//   - LogicalShardFor hashes into a fixed number of logical shards and looks the database up in a
//     placement table, so adding a database moves whole logical shards;
//   - Scatter runs one query on every shard at once and returns when the slowest shard answers,
//     cancelling the rest when one fails.
package sharding

import (
	"context"
	"database/sql"
	"hash/fnv"
	"strconv"
	"sync"
)

// Hash32 is FNV-1a with the murmur3 finalizer so close keys spread out.
func Hash32(key string) uint32 {
	f := fnv.New32a()
	f.Write([]byte(key))
	h := f.Sum32()
	h ^= h >> 16
	h *= 0x85ebca6b
	h ^= h >> 13
	h *= 0xc2b2ae35
	h ^= h >> 16
	return h
}

// ShardFor is hash(key) mod shards. Changing shards moves most keys.
func ShardFor(key string, shards int) int {
	return int(Hash32(key) % uint32(shards))
}

// LogicalShardFor returns the database of key's logical shard; placement[logical] is a database.
func LogicalShardFor(key string, placement []int) int {
	return placement[Hash32(key)%uint32(len(placement))]
}

// Scatter calls query for shards 0..n-1 concurrently and returns the results in shard order.
func Scatter[T any](ctx context.Context, n int, query func(ctx context.Context, shard int) ([]T, error)) ([][]T, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	results := make([][]T, n)
	errs := make([]error, n)
	var wg sync.WaitGroup
	for shard := 0; shard < n; shard++ {
		wg.Add(1)
		go func(shard int) {
			defer wg.Done()
			results[shard], errs[shard] = query(ctx, shard)
			if errs[shard] != nil {
				cancel()
			}
		}(shard)
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			return nil, err
		}
	}
	return results, nil
}

// User is one row of users on any shard.
type User struct {
	ID    int64
	Email string
}

// FindByID asks only the shard that holds id; the shard key is the id in decimal, as in router.ts.
// The recorded runs used router.ts with the Node pg driver; these two functions are compile-checked.
func FindByID(ctx context.Context, shards []*sql.DB, id int64) (User, error) {
	var u User
	err := shards[ShardFor(strconv.FormatInt(id, 10), len(shards))].
		QueryRowContext(ctx, "SELECT id, email FROM users WHERE id = $1", id).Scan(&u.ID, &u.Email)
	return u, err
}

// FindByEmail has no shard key, so it asks every shard.
func FindByEmail(ctx context.Context, shards []*sql.DB, email string) ([]User, error) {
	lists, err := Scatter(ctx, len(shards), func(ctx context.Context, shard int) ([]User, error) {
		rows, err := shards[shard].QueryContext(ctx, "SELECT id, email FROM users WHERE email = $1", email)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		var found []User
		for rows.Next() {
			var u User
			if err := rows.Scan(&u.ID, &u.Email); err != nil {
				return nil, err
			}
			found = append(found, u)
		}
		return found, rows.Err()
	})
	if err != nil {
		return nil, err
	}
	var all []User
	for _, list := range lists {
		all = append(all, list...)
	}
	return all, nil
}
