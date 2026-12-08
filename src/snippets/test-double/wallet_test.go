package testdouble

import (
	"errors"
	"path/filepath"
	"testing"
)

func TestFileStoreContract(t *testing.T) {
	CheckStoreContract(t, func(t *testing.T) Store {
		return NewFileStore(filepath.Join(t.TempDir(), "balances.json"))
	})
}

func TestFakeContract(t *testing.T) {
	CheckStoreContract(t, func(*testing.T) Store { return NewFake() })
}

// dummyAudit fills a parameter the tested path never uses.
type dummyAudit struct{ t *testing.T }

func (d dummyAudit) Rejected(string, string, int64, string) { d.t.Fatal("dummy audit was used") }

// spyAudit and spyNotifier record how they were called.
type spyAudit struct{ rejected int }

func (s *spyAudit) Rejected(string, string, int64, string) { s.rejected++ }

type spyNotifier struct{ sent []string }

func (s *spyNotifier) Notify(id, message string) error {
	s.sent = append(s.sent, id+": "+message)
	return nil
}

func balances(t *testing.T, s Store, ids ...string) []int64 {
	t.Helper()
	out := make([]int64, len(ids))
	for i, id := range ids {
		cents, err := s.Balance(id)
		if err != nil {
			t.Fatalf("Balance(%s): %v", id, err)
		}
		out[i] = cents
	}
	return out
}

func TestTransferToNewAccount(t *testing.T) {
	s := NewFake()
	if err := s.SetBalance("kim", 1000); err != nil {
		t.Fatal(err)
	}
	n := &spyNotifier{}
	if err := New(s, n, dummyAudit{t}).Transfer("kim", "park", 300); err != nil {
		t.Fatal(err)
	}
	// State verification: the balances afterwards, not the calls that produced them.
	if got := balances(t, s, "kim", "park"); got[0] != 700 || got[1] != 300 {
		t.Fatalf("kim, park = %v", got)
	}
	if len(n.sent) != 1 || n.sent[0] != "park: received 300 cents from kim" {
		t.Fatalf("sent = %q", n.sent)
	}
}

func TestTransferInsufficientFunds(t *testing.T) {
	s := NewFake()
	if err := s.SetBalance("kim", 100); err != nil {
		t.Fatal(err)
	}
	audit := &spyAudit{}
	n := &spyNotifier{}
	err := New(s, n, audit).Transfer("kim", "lee", 300)
	if !errors.Is(err, ErrInsufficientFunds) {
		t.Fatalf("err = %v", err)
	}
	if got := balances(t, s, "kim"); got[0] != 100 {
		t.Fatalf("kim = %v", got)
	}
	if audit.rejected != 1 || len(n.sent) != 0 {
		t.Fatalf("audit = %d, sent = %q", audit.rejected, n.sent)
	}
}

func TestDepositOnRealStore(t *testing.T) {
	s := NewFileStore(filepath.Join(t.TempDir(), "balances.json"))
	w := New(s, &spyNotifier{}, dummyAudit{t})
	for _, cents := range []int64{500, 250} {
		if err := w.Deposit("lee", cents); err != nil {
			t.Fatal(err)
		}
	}
	if got := balances(t, s, "lee"); got[0] != 750 {
		t.Fatalf("lee = %v", got)
	}
}
