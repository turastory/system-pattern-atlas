// Package testdouble shows a fake that stays true to the real implementation. FileStore is the
// real account store and Fake its in-memory stand-in; both run the same contract tests
// (CheckStoreContract), so when the store's rules change, the fake has to change with them and
// the wallet tests that use it see the new rules. Wallet takes its store, notifier and audit log
// through New, the seam where a test puts its doubles.
package testdouble

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"testing"
)

var (
	// ErrNotFound is returned for an account that was never written.
	ErrNotFound = errors.New("store: account not found")
	// ErrNegative is returned when a balance would go below zero.
	ErrNegative = errors.New("store: negative balance")
	// ErrInsufficientFunds is returned when the sender's balance is below the amount.
	ErrInsufficientFunds = errors.New("wallet: insufficient funds")
	// ErrSameAccount is returned for a transfer from an account to itself.
	ErrSameAccount = errors.New("wallet: same account")
)

// Store reads and writes account balances in cents.
type Store interface {
	// Balance returns the balance of an account, or ErrNotFound if it was never written.
	Balance(id string) (int64, error)
	// SetBalance writes a balance, creating the account when it is new.
	SetBalance(id string, cents int64) error
}

// FileStore is the real store: a JSON file of balances, read and rewritten on every call.
type FileStore struct{ path string }

// NewFileStore returns a store backed by the file at path, created on the first write.
func NewFileStore(path string) *FileStore { return &FileStore{path: path} }

func (s *FileStore) load() (map[string]int64, error) {
	balances := map[string]int64{}
	data, err := os.ReadFile(s.path)
	if errors.Is(err, os.ErrNotExist) {
		return balances, nil
	}
	if err != nil {
		return nil, err
	}
	return balances, json.Unmarshal(data, &balances)
}

// Balance implements Store.
func (s *FileStore) Balance(id string) (int64, error) {
	balances, err := s.load()
	if err != nil {
		return 0, err
	}
	cents, ok := balances[id]
	if !ok {
		return 0, ErrNotFound
	}
	return cents, nil
}

// SetBalance implements Store.
func (s *FileStore) SetBalance(id string, cents int64) error {
	if cents < 0 {
		return ErrNegative
	}
	balances, err := s.load()
	if err != nil {
		return err
	}
	balances[id] = cents
	data, err := json.Marshal(balances)
	if err != nil {
		return err
	}
	return os.WriteFile(s.path, data, 0o600)
}

// Fake is an in-memory Store. It takes a shortcut (no file) that makes it unfit for production,
// and passes CheckStoreContract like FileStore.
type Fake struct{ balances map[string]int64 }

// NewFake returns an empty in-memory store.
func NewFake() *Fake { return &Fake{balances: map[string]int64{}} }

// Balance implements Store.
func (f *Fake) Balance(id string) (int64, error) {
	cents, ok := f.balances[id]
	if !ok {
		return 0, ErrNotFound
	}
	return cents, nil
}

// SetBalance implements Store.
func (f *Fake) SetBalance(id string, cents int64) error {
	if cents < 0 {
		return ErrNegative
	}
	f.balances[id] = cents
	return nil
}

// CheckStoreContract runs the rules every Store must follow against stores made by newStore.
func CheckStoreContract(t *testing.T, newStore func(t *testing.T) Store) {
	t.Run("reads back what it wrote", func(t *testing.T) {
		s := newStore(t)
		if err := s.SetBalance("kim", 1200); err != nil {
			t.Fatal(err)
		}
		if got, err := s.Balance("kim"); err != nil || got != 1200 {
			t.Fatalf("Balance = %d, %v; want 1200, nil", got, err)
		}
	})
	t.Run("unknown account is not found", func(t *testing.T) {
		if _, err := newStore(t).Balance("nobody"); !errors.Is(err, ErrNotFound) {
			t.Fatalf("Balance = %v; want ErrNotFound", err)
		}
	})
	t.Run("rejects a negative balance", func(t *testing.T) {
		if err := newStore(t).SetBalance("kim", -1); !errors.Is(err, ErrNegative) {
			t.Fatalf("SetBalance(-1) = %v; want ErrNegative", err)
		}
	})
}

// Notifier tells an account holder about money they received.
type Notifier interface {
	Notify(id, message string) error
}

// Audit records transfers the wallet rejected.
type Audit interface {
	Rejected(from, to string, cents int64, reason string)
}

// Wallet moves money between accounts.
type Wallet struct {
	store    Store
	notifier Notifier
	audit    Audit
}

// New returns a wallet over the given store, notifier and audit log.
func New(s Store, n Notifier, a Audit) *Wallet { return &Wallet{store: s, notifier: n, audit: a} }

// balance reads an account, treating one that was never written as 0.
func (w *Wallet) balance(id string) (int64, error) {
	cents, err := w.store.Balance(id)
	if errors.Is(err, ErrNotFound) {
		return 0, nil
	}
	return cents, err
}

// Deposit adds cents to an account, opening it when it is new.
func (w *Wallet) Deposit(id string, cents int64) error {
	balance, err := w.balance(id)
	if err != nil {
		return err
	}
	return w.store.SetBalance(id, balance+cents)
}

// Transfer moves cents from one account to another and notifies the receiver.
func (w *Wallet) Transfer(from, to string, cents int64) error {
	if from == to {
		return ErrSameAccount
	}
	fromBalance, err := w.balance(from)
	if err != nil {
		return err
	}
	toBalance, err := w.balance(to)
	if err != nil {
		return err
	}
	if fromBalance < cents {
		w.audit.Rejected(from, to, cents, "insufficient funds")
		return ErrInsufficientFunds
	}
	if err := w.store.SetBalance(from, fromBalance-cents); err != nil {
		return err
	}
	if err := w.store.SetBalance(to, toBalance+cents); err != nil {
		return err
	}
	return w.notifier.Notify(to, fmt.Sprintf("received %d cents from %s", cents, from))
}
