package networkpartition

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"syscall"
	"testing"
	"time"
)

func TestQuorumIsAStrictMajority(t *testing.T) {
	for members, want := range map[int]int{1: 1, 2: 2, 3: 2, 4: 3, 5: 3} {
		if got := Quorum(members); got != want {
			t.Fatalf("Quorum(%d) = %d, want %d", members, got, want)
		}
	}
	if CanCommit(1, 3) || !CanCommit(2, 3) {
		t.Fatal("in a 3-member cluster one member alone must not commit and two must")
	}
}

func TestClassify(t *testing.T) {
	refused := &net.OpError{Op: "dial", Err: os.NewSyscallError("connect", syscall.ECONNREFUSED)}
	cases := []struct {
		err  error
		want Kind
	}{
		{nil, OK},
		{context.DeadlineExceeded, Unknown},
		{fmt.Errorf("put: %w", context.DeadlineExceeded), Unknown},
		{errors.New("etcdserver: request timed out"), Unknown},
		{refused, NotSent},
	}
	for _, c := range cases {
		got, err := Classify(c.err)
		if err != nil || got != c.want {
			t.Fatalf("Classify(%v) = %q, %v; want %q", c.err, got, err, c.want)
		}
	}
	if _, err := Classify(errors.New("etcdserver: permission denied")); err == nil {
		t.Fatal("an unrelated error must be returned")
	}
}

func TestIdempotentWriteMovesOnAfterATimeout(t *testing.T) {
	send := func(ctx context.Context, member string) error {
		if member == "np-e2" {
			<-ctx.Done() // cut off: never answers
			return ctx.Err()
		}
		return nil
	}
	kind, attempts, err := IdempotentWrite(context.Background(), []string{"np-e2", "np-e1"}, 20*time.Millisecond, send)
	if err != nil || kind != OK {
		t.Fatalf("got %q, %v", kind, err)
	}
	want := []Attempt{{"np-e2", Unknown}, {"np-e1", OK}}
	if len(attempts) != 2 || attempts[0] != want[0] || attempts[1] != want[1] {
		t.Fatalf("attempts %v, want %v", attempts, want)
	}
}
