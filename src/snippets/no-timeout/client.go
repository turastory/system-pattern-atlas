// Package notimeout calls a dependency over HTTP with and without an upper bound on the wait.
// http.Client{} and http.DefaultClient (used by http.Get) have Timeout 0, which the net/http
// docs define as no timeout: a dependency that never answers keeps the caller's goroutine and
// connection forever. A worker pool built on such a client stops once every worker waits on a
// hung call. Client.Timeout, or a context deadline per request, ends those calls and frees the
// workers.
//
// Client.Timeout: https://pkg.go.dev/net/http#Client
// AWS Builders' Library, "Timeouts, retries, and backoff with jitter":
// https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
package notimeout

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"time"
)

// NewClient returns a client whose every request, body included, ends after timeout. A timeout
// of 0 means no timeout, the same as http.Client{} and http.DefaultClient. Each client gets its
// own Transport so its connections are not shared with other clients.
func NewClient(timeout time.Duration) *http.Client {
	return &http.Client{Timeout: timeout, Transport: &http.Transport{}}
}

// Get fetches url and reads the whole body. The request ends when ctx ends, when the client's
// Timeout passes, or when the response is read.
func Get(ctx context.Context, c *http.Client, url string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := c.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, err = io.Copy(io.Discard, resp.Body)
	return err
}

// IsTimeout reports whether err ended a request because a timeout or deadline passed.
func IsTimeout(err error) bool {
	var ne net.Error
	return errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &ne) && ne.Timeout())
}

// Report counts a pool's requests.
type Report struct {
	Started, OK, TimedOut, Failed int
	InFlight                      int // started and not ended
}

// Pool sends requests through a fixed number of workers that share one client, one request at
// a time per worker, like a service with a bounded thread or goroutine pool.
type Pool struct {
	Client  *http.Client
	Workers int
	// PerRequest, when above 0, gives every request a context deadline this long, as a caller
	// would with context.WithTimeout. It works with or without Client.Timeout.
	PerRequest time.Duration

	started, ok, timedOut, failed atomic.Int64
}

// Run sends a GET to every url and returns when all of them have ended.
func (p *Pool) Run(ctx context.Context, urls []string) {
	jobs := make(chan string)
	var wg sync.WaitGroup
	for range p.Workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for url := range jobs {
				p.started.Add(1)
				p.record(p.get(ctx, url))
			}
		}()
	}
	for _, url := range urls {
		jobs <- url
	}
	close(jobs)
	wg.Wait()
}

func (p *Pool) get(ctx context.Context, url string) error {
	if p.PerRequest > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, p.PerRequest)
		defer cancel()
	}
	return Get(ctx, p.Client, url)
}

func (p *Pool) record(err error) {
	switch {
	case err == nil:
		p.ok.Add(1)
	case IsTimeout(err):
		p.timedOut.Add(1)
	default:
		p.failed.Add(1)
	}
}

// Snapshot reads the counters; safe while Run is going.
func (p *Pool) Snapshot() Report {
	r := Report{
		Started:  int(p.started.Load()),
		OK:       int(p.ok.Load()),
		TimedOut: int(p.timedOut.Load()),
		Failed:   int(p.failed.Load()),
	}
	r.InFlight = r.Started - r.OK - r.TimedOut - r.Failed
	return r
}
