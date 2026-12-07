// Package stranglerfig is a strangler fig facade in Go: one handler in front of a legacy system
// and its replacement, sending each endpoint to one of them by a routing table.
//
// The table is swapped as a whole with an atomic pointer, so moving an endpoint (Move) or
// sending it back (Rollback) never drops a request in flight: each request reads one table.
// Moving a route changes where new requests go; it does not undo what the other system already
// wrote to a shared database.
package stranglerfig

import (
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
	"sync/atomic"
)

// Rule sends Method requests for Path (a prefix, or the whole path with Exact) to the new system.
type Rule struct {
	Method string
	Path   string
	Exact  bool
}

func (r Rule) matches(req *http.Request) bool {
	if req.Method != r.Method {
		return false
	}
	if r.Exact {
		return req.URL.Path == r.Path
	}
	return strings.HasPrefix(req.URL.Path, r.Path)
}

// Facade routes to Modern the requests a rule names and everything else to Legacy.
type Facade struct {
	legacy, modern *httputil.ReverseProxy
	rules          atomic.Pointer[[]Rule]
}

// New returns a facade with no rules: every request goes to the legacy system.
func New(legacy, modern *url.URL) *Facade {
	f := &Facade{
		legacy: httputil.NewSingleHostReverseProxy(legacy),
		modern: httputil.NewSingleHostReverseProxy(modern),
	}
	f.rules.Store(&[]Rule{})
	return f
}

// Move sends one more endpoint to the new system.
func (f *Facade) Move(rule Rule) {
	for {
		old := f.rules.Load()
		next := append(append([]Rule{}, *old...), rule)
		if f.rules.CompareAndSwap(old, &next) {
			return
		}
	}
}

// Rollback sends the most recently moved endpoint back to the legacy system.
func (f *Facade) Rollback() {
	for {
		old := f.rules.Load()
		if len(*old) == 0 {
			return
		}
		next := append([]Rule{}, (*old)[:len(*old)-1]...)
		if f.rules.CompareAndSwap(old, &next) {
			return
		}
	}
}

// Moved reports whether req would go to the new system now.
func (f *Facade) Moved(req *http.Request) bool {
	for _, rule := range *f.rules.Load() {
		if rule.matches(req) {
			return true
		}
	}
	return false
}

func (f *Facade) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	if f.Moved(req) {
		f.modern.ServeHTTP(w, req)
		return
	}
	f.legacy.ServeHTTP(w, req)
}
