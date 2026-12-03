// Package fallback returns a predefined value when a call fails with an error it names, with
// the rules of fallback.ts except that Go errors have no class tree to find the closest match in:
//   - every error from the call goes to the handlers, like a catch block;
//   - the first handler whose Match accepts the error wins, so list the specific ones first;
//   - with no matching handler, the original error is returned.
//
// Keep fallbacks local: a fixed value, a cached copy, an empty result. A fallback that calls
// another service only runs during failures, so its load and its bugs show up then.
package fallback

import (
	"context"
	"errors"
	"time"
)

// Handler recovers from the errors Match accepts.
type Handler[T any] struct {
	Match   func(error) bool
	Recover func(error) T
}

// On builds a handler for errors that match target with errors.Is.
func On[T any](target error, fallback func(error) T) Handler[T] {
	return Handler[T]{Match: func(err error) bool { return errors.Is(err, target) }, Recover: fallback}
}

// Do runs call and, on an error a handler matches, returns that handler's value instead.
func Do[T any](ctx context.Context, call func(context.Context) (T, error), handlers ...Handler[T]) (T, error) {
	value, err := call(ctx)
	if err == nil {
		return value, nil
	}
	for _, handler := range handlers {
		if handler.Match(err) {
			return handler.Recover(err), nil
		}
	}
	return value, err
}

// WithTimeout gives call at most d; past that its context is cancelled and the error wraps
// context.DeadlineExceeded.
func WithTimeout[T any](d time.Duration, call func(context.Context) (T, error)) func(context.Context) (T, error) {
	return func(ctx context.Context) (T, error) {
		ctx, cancel := context.WithTimeout(ctx, d)
		defer cancel()
		return call(ctx)
	}
}
