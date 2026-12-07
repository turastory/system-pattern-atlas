// Package servicediscovery keeps the passing instances of a Consul service with blocking
// queries and spreads requests over them, as client-side discovery does.
//
// Watch long-polls /v1/health/service/<name>?passing=true with the last X-Consul-Index, so a
// deregistration or a failed health check reaches the client as soon as Consul has it, instead
// of after a DNS TTL. NextIndex applies Consul's rules for the index: reset when it goes
// backwards, never block on 0.
//
// https://developer.hashicorp.com/consul/api-docs/features/blocking
// https://developer.hashicorp.com/consul/api-docs/health
package servicediscovery

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"sync"
	"sync/atomic"
	"time"
)

// Instance is one passing instance of the service.
type Instance struct {
	Address string
	Port    int
}

// NextIndex returns the index for the next blocking query.
func NextIndex(sent, returned uint64) uint64 {
	if returned < sent {
		returned = 0
	}
	return max(returned, 1)
}

// Watcher holds the latest list and hands out instances round robin.
type Watcher struct {
	Consul  string // e.g. http://127.0.0.1:8500
	Service string
	Wait    time.Duration
	Client  *http.Client

	mu        sync.RWMutex
	instances []Instance
	next      atomic.Uint64
}

// Pick returns the next instance, or false when none is passing.
func (w *Watcher) Pick() (Instance, bool) {
	w.mu.RLock()
	defer w.mu.RUnlock()
	if len(w.instances) == 0 {
		return Instance{}, false
	}
	n := w.next.Add(1) - 1
	return w.instances[n%uint64(len(w.instances))], true
}

// Instances returns a copy of the current list.
func (w *Watcher) Instances() []Instance {
	w.mu.RLock()
	defer w.mu.RUnlock()
	return append([]Instance(nil), w.instances...)
}

// Run keeps the list up to date until ctx ends. onChange, if set, sees every list returned.
func (w *Watcher) Run(ctx context.Context, onChange func([]Instance)) error {
	client := w.Client
	if client == nil {
		client = http.DefaultClient
	}
	wait := w.Wait
	if wait == 0 {
		wait = 30 * time.Second
	}
	index := uint64(1)
	for ctx.Err() == nil {
		list, returned, err := w.query(ctx, client, index, wait)
		if err != nil {
			select {
			case <-ctx.Done():
			case <-time.After(time.Second):
			}
			continue
		}
		index = NextIndex(index, returned)
		w.mu.Lock()
		w.instances = list
		w.mu.Unlock()
		if onChange != nil {
			onChange(list)
		}
	}
	return ctx.Err()
}

func (w *Watcher) query(ctx context.Context, client *http.Client, index uint64, wait time.Duration) ([]Instance, uint64, error) {
	q := url.Values{"passing": {"true"}, "index": {strconv.FormatUint(index, 10)}, "wait": {wait.String()}}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet,
		fmt.Sprintf("%s/v1/health/service/%s?%s", w.Consul, url.PathEscape(w.Service), q.Encode()), nil)
	if err != nil {
		return nil, 0, err
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, 0, fmt.Errorf("consul: %s", res.Status)
	}
	var entries []struct {
		Service struct {
			Address string
			Port    int
		}
	}
	if err := json.NewDecoder(res.Body).Decode(&entries); err != nil {
		return nil, 0, err
	}
	list := make([]Instance, 0, len(entries))
	for _, e := range entries {
		list = append(list, Instance{Address: e.Service.Address, Port: e.Service.Port})
	}
	returned, _ := strconv.ParseUint(res.Header.Get("X-Consul-Index"), 10, 64)
	return list, returned, nil
}
