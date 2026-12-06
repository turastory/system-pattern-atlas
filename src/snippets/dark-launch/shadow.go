// Package darklaunch sends a copy of live read requests to a new code path (the candidate) in
// the background, compares its answer with the current path's (the primary) and always returns
// the primary's. The user's latency stays the primary's: the copy runs after the answer is in
// hand, under its own timeout, and is dropped when too many copies are already in flight.
// Requests that change state are never copied, so the candidate cannot charge or mail twice.
// The recorded runs on this page use this package in the application.
package darklaunch

import (
	"context"
	"net/http"
	"reflect"
	"sync/atomic"
	"time"
)

// Answer is what a path returned for one request.
type Answer struct {
	Status int
	Body   map[string]any
}

// Call runs one path for the request.
type Call func(ctx context.Context, r *http.Request) (Answer, error)

// Result is one comparison, handed to Shadow.Report.
type Result struct {
	Path      string
	IsMatch   bool
	Candidate Answer
	Err       error // the candidate's error or timeout
	Elapsed   time.Duration
}

// Shadow wires a primary and a candidate path.
type Shadow struct {
	Candidate Call
	// Ignore lists body fields that differ on every call (timestamps, request IDs). Without
	// it every answer is a mismatch and the real ones are lost in the noise.
	Ignore []string
	// Timeout bounds one candidate call. It never delays the user's answer.
	Timeout time.Duration
	// MaxInFlight caps concurrent candidate calls; extra copies are dropped, not queued.
	MaxInFlight int64
	// Report receives every comparison; it runs on the copy's goroutine.
	Report func(Result)

	inFlight atomic.Int64
	Dropped  atomic.Int64
}

// IsCopyable reports whether a request may be sent twice: only reads.
func IsCopyable(r *http.Request) bool {
	return r.Method == http.MethodGet || r.Method == http.MethodHead
}

// Serve answers with the primary and, for a copyable request, starts the candidate after it.
func (s *Shadow) Serve(ctx context.Context, r *http.Request, primary Call) (Answer, error) {
	answer, err := primary(ctx, r)
	if err != nil || !IsCopyable(r) {
		return answer, err
	}
	if n := s.inFlight.Add(1); s.MaxInFlight > 0 && n > s.MaxInFlight {
		s.inFlight.Add(-1)
		s.Dropped.Add(1)
		return answer, nil
	}
	// The copy must outlive the user's request, so it does not inherit its cancellation.
	copyCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), s.Timeout)
	go func() {
		defer cancel()
		defer s.inFlight.Add(-1)
		start := time.Now()
		candidate, cerr := s.Candidate(copyCtx, r.Clone(copyCtx))
		if s.Report != nil {
			s.Report(Result{
				Path:      r.URL.Path,
				IsMatch:   cerr == nil && Same(answer, candidate, s.Ignore),
				Candidate: candidate,
				Err:       cerr,
				Elapsed:   time.Since(start),
			})
		}
	}()
	return answer, nil
}

// Same compares status and every body field except the ignored ones.
func Same(a, b Answer, ignore []string) bool {
	if a.Status != b.Status {
		return false
	}
	skip := make(map[string]bool, len(ignore))
	for _, field := range ignore {
		skip[field] = true
	}
	for key, value := range a.Body {
		if !skip[key] && !reflect.DeepEqual(value, b.Body[key]) {
			return false
		}
	}
	for key := range b.Body {
		if _, ok := a.Body[key]; !ok && !skip[key] {
			return false
		}
	}
	return true
}
