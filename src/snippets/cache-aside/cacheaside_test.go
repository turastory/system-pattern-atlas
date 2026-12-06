package cacheaside

import (
	"context"
	"sync"
	"testing"
	"time"
)

// memory is Redis in memory without expiry: the tests run within any TTL.
type memory struct {
	mu   sync.Mutex
	keys map[string]string
}

func newMemory() *memory { return &memory{keys: map[string]string{}} }

func (m *memory) Get(_ context.Context, key string) (string, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	v, ok := m.keys[key]
	return v, ok, nil
}

func (m *memory) SetPX(_ context.Context, key, value string, _ time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.keys[key] = value
	return nil
}

func (m *memory) SetNXPX(_ context.Context, key, value string, _ time.Duration) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.keys[key]; ok {
		return false, nil
	}
	m.keys[key] = value
	return true, nil
}

func (m *memory) Del(_ context.Context, keys ...string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, k := range keys {
		delete(m.keys, k)
	}
	return nil
}

func (m *memory) SetIfLease(_ context.Context, key, leaseKey, token, value string, _ time.Duration) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.keys[leaseKey] != token {
		return false, nil
	}
	m.keys[key] = value
	delete(m.keys, leaseKey)
	return true, nil
}

// db is one product price; loads count the queries.
type db struct {
	mu    sync.Mutex
	price string
	loads int
}

func (d *db) load(context.Context, string) (string, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.loads++
	return d.price, nil
}

func (d *db) set(price string) func(context.Context) error {
	return func(context.Context) error {
		d.mu.Lock()
		defer d.mu.Unlock()
		d.price = price
		return nil
	}
}

func TestReadMissesOnceThenHits(t *testing.T) {
	ctx := context.Background()
	c, d := newMemory(), &db{price: "1007"}
	for i := 0; i < 3; i++ {
		v, hit, err := Read(ctx, c, "product:7", d.load, time.Minute)
		if err != nil || v != "1007" || hit != (i > 0) {
			t.Fatalf("read %d: %q hit=%v err=%v", i, v, hit, err)
		}
	}
	if d.loads != 1 {
		t.Fatalf("loads = %d, want 1", d.loads)
	}
}

func TestWriteDeletesSoTheNextReadLoadsTheNewValue(t *testing.T) {
	ctx := context.Background()
	c, d := newMemory(), &db{price: "1007"}
	_, _, _ = Read(ctx, c, "product:7", d.load, time.Minute)
	if err := Write(ctx, c, "product:7", d.set("1107")); err != nil {
		t.Fatal(err)
	}
	if v, hit, _ := Read(ctx, c, "product:7", d.load, time.Minute); v != "1107" || hit {
		t.Fatalf("after write: %q hit=%v", v, hit)
	}
}

// The stale set of the recorded run: the reader loads 1007, the writer updates and deletes,
// and only then does the reader store. Plain Read leaves 1007 cached; the lease refuses it.
func TestLeaseRefusesASetFromBeforeTheWrite(t *testing.T) {
	for _, lease := range []bool{false, true} {
		ctx := context.Background()
		c, d := newMemory(), &db{price: "1007"}
		loaded, resume := make(chan struct{}), make(chan struct{})
		slow := func(ctx context.Context, key string) (string, error) {
			v, err := d.load(ctx, key)
			close(loaded)
			<-resume
			return v, err
		}
		done := make(chan LeaseResult)
		go func() {
			if lease {
				r, _ := ReadWithLease(ctx, c, "product:7", slow, LeaseOptions{TTL: time.Minute, Lease: time.Second, Retry: time.Millisecond, MaxRetries: 10})
				done <- r
				return
			}
			v, _, _ := Read(ctx, c, "product:7", slow, time.Minute)
			done <- LeaseResult{Value: v}
		}()
		<-loaded
		if err := Write(ctx, c, "product:7", d.set("1107")); err != nil {
			t.Fatal(err)
		}
		close(resume)
		r := <-done
		cached, _, _ := c.Get(ctx, "product:7")
		if !lease && cached != "1007" {
			t.Fatalf("without a lease: cached %q, want the stale 1007", cached)
		}
		if lease && (r.Stored || cached != "") {
			t.Fatalf("with a lease: stored=%v cached %q, want refused and empty", r.Stored, cached)
		}
	}
}

func TestLeaseLetsOneOfManyReadersLoad(t *testing.T) {
	ctx := context.Background()
	c, d := newMemory(), &db{price: "1007"}
	gate := make(chan struct{})
	slow := func(ctx context.Context, key string) (string, error) {
		<-gate
		return d.load(ctx, key)
	}
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			r, err := ReadWithLease(ctx, c, "product:7", slow, LeaseOptions{TTL: time.Minute, Lease: time.Second, Retry: time.Millisecond, MaxRetries: 1000})
			if err != nil || r.Value != "1007" {
				t.Errorf("reader: %+v %v", r, err)
			}
		}()
	}
	time.Sleep(20 * time.Millisecond)
	close(gate)
	wg.Wait()
	if d.loads != 1 {
		t.Fatalf("loads = %d, want 1", d.loads)
	}
}
