// Package cdn is the origin side of a CDN: the handler decides, per response, whether shared
// caches (CDN edges, a reverse proxy) may store it and for how long (Cache-Control s-maxage,
// max-age, private, no-store), which request headers split the cached copies (Vary), and it
// names static files by their content so a new version gets a new URL instead of a purge.
// The recorded runs on this page put this handler behind nginx edge caches (nginx.conf).
package cdn

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"path"
	"strings"
	"time"
)

// Policy is the caching instruction the origin sends with a successful response.
type Policy struct {
	MaxAge  time.Duration // for every cache, browsers included
	SMaxAge time.Duration // for shared caches only; overrides MaxAge there. 0 leaves it out
	Private bool          // a shared cache must not store the response
	NoStore bool          // no cache may store the response
	Vary    []string      // request headers that select a different cached copy
}

// CacheControl renders the policy, e.g. "public, max-age=0, s-maxage=60".
func (p Policy) CacheControl() string {
	if p.NoStore {
		return "no-store"
	}
	parts := []string{}
	if p.Private {
		parts = append(parts, "private")
	} else if p.SMaxAge > 0 {
		parts = append(parts, "public")
	}
	parts = append(parts, fmt.Sprintf("max-age=%d", int(p.MaxAge.Seconds())))
	if p.SMaxAge > 0 && !p.Private {
		parts = append(parts, fmt.Sprintf("s-maxage=%d", int(p.SMaxAge.Seconds())))
	}
	return strings.Join(parts, ", ")
}

// Handler serves what load returns with the policy's headers. A load error becomes a 500
// with no-store, so no edge keeps the error in place of the last good copy.
func Handler(policy Policy, load func(r *http.Request) (string, error)) http.Handler {
	cacheControl := policy.CacheControl()
	vary := strings.Join(policy.Vary, ", ")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := load(r)
		if err != nil {
			w.Header().Set("Cache-Control", "no-store")
			http.Error(w, "origin error", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Cache-Control", cacheControl)
		if vary != "" {
			w.Header().Set("Vary", vary)
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte(body))
	})
}

// VersionedName puts the first 8 hex digits of the content's SHA-256 before the extension:
// "app.js" becomes "app.1a2b3c4d.js". A changed file gets a new URL, so every edge misses
// once and fetches it, and the old URL can keep a long max-age.
func VersionedName(name string, content []byte) string {
	sum := sha256.Sum256(content)
	ext := path.Ext(name)
	return strings.TrimSuffix(name, ext) + "." + hex.EncodeToString(sum[:])[:8] + ext
}
