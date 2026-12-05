// Package networkpartition holds the client and member rules for a network partition, as the
// etcd runs on this page show them:
//   - A member commits a write only while it reaches a majority of the voting members
//     (Quorum(n) = n/2 + 1). The side without a majority must refuse or serve old data.
//   - A client whose request times out doesn't know what happened. A member cut off from its
//     peers and a paused member both look like a timeout; the write may or may not be applied
//     later. A refused connection is different: the request never reached a server.
//   - So a timed-out write may be retried through another member only when repeating it is
//     harmless (setting a key to a value, or a request with an idempotency key).
package networkpartition

import (
	"context"
	"errors"
	"syscall"
	"time"
)

// Quorum is the number of members that must answer for a write to commit: a strict majority.
func Quorum(members int) int {
	if members < 1 {
		panic("members must be >= 1")
	}
	return members/2 + 1
}

// CanCommit reports whether a member that reaches `reachable` voting members, itself included,
// can commit.
func CanCommit(reachable, members int) bool {
	return reachable >= Quorum(members)
}

// Kind sorts the result of one call.
type Kind string

const (
	OK Kind = "ok"
	// Unknown: timed out, so the write may or may not have been applied.
	Unknown Kind = "unknown"
	// NotSent: the connection was refused, so the request never reached a server.
	NotSent Kind = "notSent"
)

// ServerTimeouts are etcd errors that mean the server gave up waiting, the same as a client
// timeout.
var ServerTimeouts = []string{
	"etcdserver: request timed out",
	"etcdserver: request timed out, possibly due to previous leader failure",
}

// Classify sorts an error from a call made with a deadline. Any other error is returned as is.
func Classify(err error) (Kind, error) {
	switch {
	case err == nil:
		return OK, nil
	case errors.Is(err, context.DeadlineExceeded):
		return Unknown, nil
	case errors.Is(err, syscall.ECONNREFUSED), errors.Is(err, syscall.EHOSTUNREACH),
		errors.Is(err, syscall.ENETUNREACH):
		return NotSent, nil
	}
	for _, text := range ServerTimeouts {
		if err.Error() == text {
			return Unknown, nil
		}
	}
	return "", err
}

// Attempt is one member tried by IdempotentWrite.
type Attempt struct {
	Member string
	Kind   Kind
}

// IdempotentWrite sends an idempotent write to each member in turn, each with a fresh
// deadline, until one succeeds. A timeout on one member says nothing about the others.
func IdempotentWrite(
	ctx context.Context,
	members []string,
	timeout time.Duration,
	send func(ctx context.Context, member string) error,
) (Kind, []Attempt, error) {
	attempts := make([]Attempt, 0, len(members))
	last := NotSent
	for _, member := range members {
		callCtx, cancel := context.WithTimeout(ctx, timeout)
		kind, err := Classify(send(callCtx, member))
		cancel()
		if err != nil {
			return "", attempts, err
		}
		attempts = append(attempts, Attempt{Member: member, Kind: kind})
		last = kind
		if kind == OK {
			break
		}
	}
	return last, attempts, nil
}
