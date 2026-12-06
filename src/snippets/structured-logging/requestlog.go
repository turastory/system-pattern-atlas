// Package structuredlogging writes one JSON log line per HTTP request with log/slog and carries
// the request ID to downstream services in the X-Request-ID header.
//
// Every line has the same keys (request_id, method, route, status, duration_ms), so a reader
// filters by field instead of matching text. A handler adds its own fields, such as user_id, to
// the request's line with AddAttrs. User input stays inside a JSON string: a newline in it is
// written as \n and cannot start a new line in the file.
//
// The recorded structured-logging runs on this page logged both services through this code.
package structuredlogging

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"log/slog"
	"net/http"
	"sync"
	"time"
)

// RequestIDHeader carries the request ID between services.
const RequestIDHeader = "X-Request-ID"

type ctxKey struct{}

// line collects the fields of one request's log line.
type line struct {
	id    string
	mu    sync.Mutex
	attrs []slog.Attr
}

// NewRequestID returns 16 random bytes in hex.
func NewRequestID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

// RequestID is the ID of the request ctx belongs to, or "" outside Middleware.
func RequestID(ctx context.Context) string {
	if l, ok := ctx.Value(ctxKey{}).(*line); ok {
		return l.id
	}
	return ""
}

// AddAttrs adds fields to the request's log line. Outside Middleware it does nothing.
func AddAttrs(ctx context.Context, attrs ...slog.Attr) {
	if l, ok := ctx.Value(ctxKey{}).(*line); ok {
		l.mu.Lock()
		l.attrs = append(l.attrs, attrs...)
		l.mu.Unlock()
	}
}

// Propagate copies the request ID of req's context to its X-Request-ID header. Call it on every
// outgoing request so the next service logs the same ID.
func Propagate(req *http.Request) {
	if id := RequestID(req.Context()); id != "" {
		req.Header.Set(RequestIDHeader, id)
	}
}

type recorder struct {
	http.ResponseWriter
	status int
}

func (r *recorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

// Middleware takes the request ID from X-Request-ID or makes one, returns it in the response
// header, and after next returns writes one line "request" with the fixed fields and the ones the
// handler added. route is the route pattern, not the raw path, so its values stay few.
func Middleware(logger *slog.Logger, route string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		id := r.Header.Get(RequestIDHeader)
		if id == "" {
			id = NewRequestID()
		}
		l := &line{id: id}
		w.Header().Set(RequestIDHeader, id)
		rec := &recorder{ResponseWriter: w, status: http.StatusOK}
		ctx := context.WithValue(r.Context(), ctxKey{}, l)
		next.ServeHTTP(rec, r.WithContext(ctx))

		level := slog.LevelInfo
		if rec.status >= 500 {
			level = slog.LevelError
		}
		attrs := []slog.Attr{
			slog.String("request_id", id),
			slog.String("method", r.Method),
			slog.String("route", route),
			slog.Int("status", rec.status),
			slog.Float64("duration_ms", float64(time.Since(start).Microseconds())/1000),
		}
		l.mu.Lock()
		attrs = append(attrs, l.attrs...)
		l.mu.Unlock()
		logger.LogAttrs(ctx, level, "request", attrs...)
	})
}
