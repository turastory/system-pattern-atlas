// Package synchronousio shows where blocking I/O still costs threads in Go. A goroutine that
// waits on a network connection is parked by the runtime poller and holds no OS thread, so Go
// code can call net/http synchronously. A goroutine blocked in a system call the poller does not
// handle (a raw blocking file descriptor, a cgo call) keeps its thread. A Go service bounds the
// number of calls in flight to a dependency with a limit, not with the size of a thread pool.
package synchronousio

import (
	"context"
	"io"
	"net/http"
	"runtime/metrics"
	"sync"
)

// Runtime counts from runtime/metrics (Go 1.26 or later). ok is false on an older runtime.
func readMetric(name string) (value uint64, ok bool) {
	sample := []metrics.Sample{{Name: name}}
	metrics.Read(sample)
	if sample[0].Value.Kind() != metrics.KindUint64 {
		return 0, false
	}
	return sample[0].Value.Uint64(), true
}

// Threads is the number of live OS threads the Go runtime owns.
func Threads() (uint64, bool) { return readMetric("/sched/threads/total:threads") }

// InSyscall is the approximate number of goroutines running or blocked in a system call or cgo.
func InSyscall() (uint64, bool) { return readMetric("/sched/goroutines/not-in-go:goroutines") }

// Waiting is the approximate number of goroutines waiting on I/O or a sync primitive.
func Waiting() (uint64, bool) { return readMetric("/sched/goroutines/waiting:goroutines") }

// Fanout sends n GET requests at once, one goroutine each, with plain synchronous calls, and
// returns the first error after every call has finished. ctx bounds every call.
func Fanout(ctx context.Context, client *http.Client, url string, n int) error {
	errs := make(chan error, n)
	var wg sync.WaitGroup
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- get(ctx, client, url)
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			return err
		}
	}
	return nil
}

func get(ctx context.Context, client *http.Client, url string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, err = io.Copy(io.Discard, resp.Body)
	return err
}

// Limit allows at most a fixed number of calls in flight, for the dependency's sake: goroutines
// are cheap, but the database or service behind them is not.
type Limit struct{ slots chan struct{} }

// NewLimit allows n calls at once.
func NewLimit(n int) *Limit { return &Limit{slots: make(chan struct{}, n)} }

// Do waits for a slot, or for ctx, then runs call.
func (l *Limit) Do(ctx context.Context, call func() error) error {
	select {
	case l.slots <- struct{}{}:
	case <-ctx.Done():
		return ctx.Err()
	}
	defer func() { <-l.slots }()
	return call()
}
