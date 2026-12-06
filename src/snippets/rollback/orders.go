// Package rollback holds two things a release needs so that going back is possible.
//
//   - Release says which order statuses a version can read and which it writes. Rolling back
//     from one release to another is safe only when the older one can read everything the newer
//     one wrote: data outlives the code that wrote it. A release that reads a new status but
//     does not write it yet (Prepare) makes the next release safe to undo.
//   - Flag is a kill switch read from a file and polled, so turning a feature off needs no
//     deploy. Requests see the change within one poll interval.
//
// The recorded rollback runs on this page ran this code in every Pod.
package rollback

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"sync/atomic"
	"time"
)

// Release is one version of the orders service.
type Release struct {
	Version string
	Reads   []string // statuses it can decode
	Writes  []string // statuses it may store
}

var (
	V1      = Release{"v1", []string{"pending", "paid", "shipped"}, []string{"pending", "paid", "shipped"}}
	Prepare = Release{"v1.5", []string{"pending", "paid", "shipped", "on_hold"}, V1.Writes}
	V2      = Release{"v2", Prepare.Reads, Prepare.Reads}
)

// ErrUnknownStatus is what an older release returns for a status a newer one wrote.
type ErrUnknownStatus struct{ Version, Status string }

func (e ErrUnknownStatus) Error() string {
	return fmt.Sprintf("%s cannot read order status %q", e.Version, e.Status)
}

// Decode checks a stored status against what this release understands.
func (r Release) Decode(status string) (string, error) {
	if !slices.Contains(r.Reads, status) {
		return "", ErrUnknownStatus{r.Version, status}
	}
	return status, nil
}

// SafeToRollBack reports whether prev can read every status r may have written.
func (r Release) SafeToRollBack(prev Release) bool {
	for _, s := range r.Writes {
		if !slices.Contains(prev.Reads, s) {
			return false
		}
	}
	return true
}

// Flag is one boolean read from a JSON file such as {"new-checkout": true}.
type Flag struct{ on atomic.Bool }

// On reports the value from the last successful read.
func (f *Flag) On() bool { return f.on.Load() }

// WatchFlag reads name from path now and every interval until ctx is done. A missing or broken
// file keeps the last value.
func WatchFlag(ctx context.Context, path, name string, initial bool, interval time.Duration) *Flag {
	f := &Flag{}
	f.on.Store(initial)
	read := func() {
		b, err := os.ReadFile(path)
		if err != nil {
			return
		}
		var values map[string]bool
		if json.Unmarshal(b, &values) != nil {
			return
		}
		if v, ok := values[name]; ok {
			f.on.Store(v)
		}
	}
	read()
	go func() {
		t := time.NewTicker(interval)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				read()
			}
		}
	}()
	return f
}
