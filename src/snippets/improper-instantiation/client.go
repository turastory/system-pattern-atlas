// Package instantiation builds the HTTP client once and shares it, instead of building a new
// http.Client with its own Transport for every request. A Transport keeps the connection pool, so
// a new one per request opens a new TCP (and TLS) connection per request and leaves the old one
// idle until something closes it.
//
// net/http: "The Client.Transport typically has internal state (cached TCP connections), so
// Clients should be reused instead of created as needed." https://pkg.go.dev/net/http#Client
// Azure Architecture Center, Improper Instantiation antipattern:
// https://learn.microsoft.com/en-us/azure/architecture/antipatterns/improper-instantiation/
package instantiation

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"sync/atomic"
	"time"
)

// NewClient builds the one client a process shares. Build it at startup and pass it to the code
// that calls out; *http.Client is safe for concurrent use.
func NewClient() *http.Client {
	return &http.Client{
		Timeout: 10 * time.Second,
		Transport: &http.Transport{
			Proxy:               http.ProxyFromEnvironment,
			MaxIdleConns:        100,
			MaxIdleConnsPerHost: 32, // the default is 2: more concurrent calls than that churn connections
			IdleConnTimeout:     90 * time.Second,
			TLSHandshakeTimeout: 10 * time.Second,
		},
	}
}

// Fetcher calls a service with a client it was given.
type Fetcher struct{ client *http.Client }

// NewFetcher returns a Fetcher that uses client for every call.
func NewFetcher(client *http.Client) *Fetcher { return &Fetcher{client: client} }

// Get fetches url with the shared client.
func (f *Fetcher) Get(ctx context.Context, url string) ([]byte, error) {
	return get(ctx, f.client, url)
}

// GetWithNewClient is the antipattern: a new client and Transport, so a new pool, per call.
// The idle connection it leaves behind stays open, because a zero Transport has no idle timeout.
func GetWithNewClient(ctx context.Context, url string) ([]byte, error) {
	client := &http.Client{Transport: &http.Transport{}}
	return get(ctx, client, url)
}

func get(ctx context.Context, client *http.Client, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	// Read the body to the end and close it, or the Transport cannot reuse the connection.
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("GET %s: %s", url, resp.Status)
	}
	return body, nil
}

// ConnCounter counts the connections a server accepts and closes. Set its Hook as
// http.Server.ConnState.
type ConnCounter struct{ accepted, closed atomic.Int64 }

// Hook is an http.Server ConnState callback.
func (c *ConnCounter) Hook(_ net.Conn, state http.ConnState) {
	switch state {
	case http.StateNew:
		c.accepted.Add(1)
	case http.StateClosed, http.StateHijacked:
		c.closed.Add(1)
	}
}

// Accepted is the number of new connections so far.
func (c *ConnCounter) Accepted() int64 { return c.accepted.Load() }

// Open is the number of connections accepted and not yet closed.
func (c *ConnCounter) Open() int64 { return c.accepted.Load() - c.closed.Load() }
