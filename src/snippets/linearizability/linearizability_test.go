package linearizability

import (
	"errors"
	"slices"
	"testing"
)

func w(value int, invoked, responded float64) Operation {
	return Operation{Kind: Write, Value: value, InvokedAt: invoked, RespondedAt: responded}
}

func r(value int, invoked, responded float64) Operation {
	return Operation{Kind: Read, Value: value, InvokedAt: invoked, RespondedAt: responded}
}

func TestOverlappingReadMayReturnEitherValue(t *testing.T) {
	for _, value := range []int{0, 1} {
		ok, _, err := Check([]Operation{w(1, 0, 10), r(value, 2, 5)}, 0)
		if err != nil || !ok {
			t.Fatalf("read %d during the write: got ok=%v err=%v, want linearizable", value, ok, err)
		}
	}
}

func TestStaleReadAfterTheWriteFinished(t *testing.T) {
	// The PostgreSQL replica run: the commit returned at 14.34 ms, then the replica returned 0.
	ok, _, err := Check([]Operation{w(1, 0, 14.34), r(0, 14.35, 15.56)}, 0)
	if err != nil || ok {
		t.Fatalf("got ok=%v err=%v, want not linearizable", ok, err)
	}
}

func TestNewThenOld(t *testing.T) {
	ok, _, _ := Check([]Operation{w(1, 0, 100), r(1, 10, 20), r(0, 30, 40)}, 0)
	if ok {
		t.Fatal("a read after a read that saw 1 returned 0, want not linearizable")
	}
}

func TestOrderRespectsRealTime(t *testing.T) {
	history := []Operation{r(0, 0, 3), w(1, 1, 8), r(1, 4, 6), w(2, 9, 12), r(2, 13, 14)}
	ok, order, err := Check(history, 0)
	if err != nil || !ok || !slices.Equal(order, []int{0, 1, 2, 3, 4}) {
		t.Fatalf("got ok=%v order=%v err=%v", ok, order, err)
	}
}

func TestTooLong(t *testing.T) {
	history := make([]Operation, MaxOperations+1)
	for i := range history {
		history[i] = w(i, float64(i), float64(i+1))
	}
	if _, _, err := Check(history, 0); !errors.Is(err, ErrTooLong) {
		t.Fatalf("got %v, want ErrTooLong", err)
	}
}
