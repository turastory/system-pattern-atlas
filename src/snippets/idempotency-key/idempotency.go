// Package idempotency is net/http middleware for the Idempotency-Key header: the first request
// with a key runs and its response is stored; a retry with the same key gets the stored
// response. A retry while the first still runs gets 409, the same key with another payload 422.
//
// Store follows the statements in idempotency_keys.sql (PostgreSQL); any database fits.
package idempotency

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"strings"
	"time"
)

// Response is what a retry gets back.
type Response struct {
	Status int
	Header http.Header
	Body   []byte
}

// Record is a stored key. Locked is true while a request with the key runs.
type Record struct {
	Fingerprint string
	CreatedAt   time.Time
	LockedAt    time.Time // zero once Response is set
	Response    *Response
}

// Options: Retention is how long a key is kept (Stripe API v1: at least 24 h); LockTimeout is
// when a running request counts as dead, so another may take its key over.
type Options struct {
	Retention   time.Duration
	LockTimeout time.Duration
}

type Decision int

const (
	Execute    Decision = iota // first use, or the key expired
	Replay                     // finished: send the stored response
	InProgress                 // still running: 409
	Mismatch                   // another payload: 422
)

// Decide is the same rule as decide() in the TypeScript example.
func Decide(existing *Record, fingerprint string, now time.Time, opts Options) Decision {
	switch {
	case existing == nil || now.Sub(existing.CreatedAt) >= opts.Retention:
		return Execute
	case existing.Fingerprint != fingerprint:
		return Mismatch
	case existing.Response != nil:
		return Replay
	case !existing.LockedAt.IsZero() && now.Sub(existing.LockedAt) >= opts.LockTimeout:
		return Execute // the request holding the lock died before storing a response
	default:
		return InProgress
	}
}

// Store keeps keys per scope (the account that sent them).
type Store interface {
	// Insert claims a new key: INSERT ... ON CONFLICT DO NOTHING. True when this call created it.
	Insert(ctx context.Context, scope, key, fingerprint string) (bool, error)
	Get(ctx context.Context, scope, key string) (*Record, error)
	// TakeOver claims an expired key or a timed-out lock in one conditional UPDATE.
	TakeOver(ctx context.Context, scope, key, fingerprint string, opts Options) (bool, error)
	Complete(ctx context.Context, scope, key string, resp Response) error
	// Release deletes a key whose request failed before applying anything.
	Release(ctx context.Context, scope, key string) error
}

// Middleware makes next run at most once per (scope, Idempotency-Key) while the key is kept.
// scopeOf returns the authenticated account. Handlers should store errors they want replayed
// as normal responses; a panic releases the key.
func Middleware(store Store, opts Options, scopeOf func(*http.Request) string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key, ok := ParseKey(r.Header.Get("Idempotency-Key"))
		if !ok {
			http.Error(w, "missing or malformed Idempotency-Key", http.StatusBadRequest)
			return
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, "cannot read body", http.StatusBadRequest)
			return
		}
		r.Body = io.NopCloser(bytes.NewReader(body))
		ctx, scope, fp := r.Context(), scopeOf(r), Fingerprint(r.Method, r.URL.Path, body)

		claimed, err := store.Insert(ctx, scope, key, fp)
		if err != nil {
			http.Error(w, "idempotency store unavailable", http.StatusServiceUnavailable)
			return
		}
		if !claimed {
			rec, err := store.Get(ctx, scope, key)
			if err != nil {
				http.Error(w, "idempotency store unavailable", http.StatusServiceUnavailable)
				return
			}
			switch Decide(rec, fp, time.Now(), opts) {
			case Replay:
				writeResponse(w, *rec.Response, true)
				return
			case Mismatch:
				http.Error(w, "Idempotency-Key reused with a different payload", http.StatusUnprocessableEntity)
				return
			case InProgress:
				http.Error(w, "a request with this Idempotency-Key is in progress", http.StatusConflict)
				return
			}
			if claimed, err = store.TakeOver(ctx, scope, key, fp, opts); err != nil || !claimed {
				http.Error(w, "a request with this Idempotency-Key is in progress", http.StatusConflict)
				return
			}
		}

		rec := &recorder{header: http.Header{}, status: http.StatusOK}
		defer func() {
			if p := recover(); p != nil {
				_ = store.Release(context.WithoutCancel(ctx), scope, key)
				panic(p)
			}
		}()
		next.ServeHTTP(rec, r)
		resp := Response{Status: rec.status, Header: rec.header, Body: rec.body.Bytes()}
		// Store even if the client went away: its retry should get this response.
		if err := store.Complete(context.WithoutCancel(ctx), scope, key, resp); err != nil {
			http.Error(w, "idempotency store unavailable", http.StatusServiceUnavailable)
			return
		}
		writeResponse(w, resp, false)
	})
}

// ParseKey accepts a Structured Field String ("...") as the IETF draft defines it, or the bare
// value Stripe and Adyen take: 1 to 255 visible ASCII characters.
func ParseKey(header string) (string, bool) {
	key := strings.TrimSpace(header)
	if len(key) >= 2 && key[0] == '"' && key[len(key)-1] == '"' {
		key = key[1 : len(key)-1]
	}
	if key == "" || len(key) > 255 {
		return "", false
	}
	for i := 0; i < len(key); i++ {
		if key[i] < 0x21 || key[i] > 0x7e {
			return "", false
		}
	}
	return key, true
}

// Fingerprint is the SHA-256 of method, path and body, as in the TypeScript example.
func Fingerprint(method, path string, body []byte) string {
	h := sha256.New()
	h.Write([]byte(method + "\n" + path + "\n"))
	h.Write(body)
	return hex.EncodeToString(h.Sum(nil))
}

func writeResponse(w http.ResponseWriter, resp Response, replayed bool) {
	for name, values := range resp.Header {
		w.Header()[name] = values
	}
	if replayed {
		w.Header().Set("Idempotent-Replayed", "true") // the header Stripe uses
	}
	w.WriteHeader(resp.Status)
	_, _ = w.Write(resp.Body)
}

// recorder captures the handler's response so it can be stored before it is sent.
type recorder struct {
	header http.Header
	status int
	body   bytes.Buffer
}

func (r *recorder) Header() http.Header         { return r.header }
func (r *recorder) WriteHeader(status int)      { r.status = status }
func (r *recorder) Write(b []byte) (int, error) { return r.body.Write(b) }
