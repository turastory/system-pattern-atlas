package endtoend

import (
	"errors"
	"math"
	"testing"
)

func TestSendVerifiedRetriesUntilTheStoredCopyMatches(t *testing.T) {
	file := []byte("source file of the operating system")
	calls := 0
	send := func(f []byte) ([32]byte, error) {
		calls++
		stored := append([]byte(nil), f...)
		switch calls {
		case 1:
			stored[3], stored[4] = stored[4], stored[3] // a gateway swaps a byte pair
		case 2:
			return [32]byte{}, errors.New("no acknowledgement")
		}
		return Digest(stored), nil
	}
	attempts, err := SendVerified(file, send, 5)
	if err != nil || attempts != 3 {
		t.Fatalf("attempts %d, err %v", attempts, err)
	}
}

func TestSendVerifiedGivesUp(t *testing.T) {
	broken := func(f []byte) ([32]byte, error) { return Digest(append(f, 0)), nil }
	if _, err := SendVerified([]byte("x"), broken, 3); !errors.Is(err, ErrGaveUp) {
		t.Fatalf("err %v", err)
	}
}

func TestExpectedAttemptsGrowsExponentiallyWithLength(t *testing.T) {
	// One message in a hundred dropped, the paper's example: a 100-packet file needs 2.73 attempts.
	if got := ExpectedAttempts(100, 0.01); math.Abs(got-2.732) > 0.001 {
		t.Fatalf("got %.4f", got)
	}
	if ExpectedAttempts(200, 0.01) <= 2*ExpectedAttempts(100, 0.01) {
		t.Fatal("doubling the length should more than double the attempts")
	}
	if ExpectedAttempts(64, 0) != 1 {
		t.Fatal("a perfect path needs one attempt")
	}
}
