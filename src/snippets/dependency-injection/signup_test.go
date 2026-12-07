package dependencyinjection

import (
	"errors"
	"testing"
	"time"
)

type memoryStore map[string]time.Time

func (m memoryStore) Has(email string) (bool, error) {
	_, ok := m[email]
	return ok, nil
}

func (m memoryStore) Add(email string, at time.Time) error {
	m[email] = at
	return nil
}

type fakeMailer struct {
	accepts bool
	sent    []string
}

func (f *fakeMailer) Send(to, template string) (bool, error) {
	if !f.accepts {
		return false, errors.New("mail API down")
	}
	f.sent = append(f.sent, to+":"+template)
	return true, nil
}

type fixedClock time.Time

func (c fixedClock) Now() time.Time { return time.Time(c) }

var signupAt = fixedClock(time.Date(2024, 2, 20, 10, 0, 0, 0, time.UTC))

func TestSignupWithFakes(t *testing.T) {
	store := memoryStore{"kim@example.com": {}}
	mailer := &fakeMailer{accepts: true}
	svc := NewSignupService(store, mailer, signupAt)

	ends, sent, err := svc.Signup(" Park@Example.com ")
	if err != nil || !sent {
		t.Fatalf("signup: %v %v", sent, err)
	}
	if want := time.Date(2024, 3, 5, 10, 0, 0, 0, time.UTC); !ends.Equal(want) {
		t.Fatalf("trial ends %v, want %v", ends, want)
	}
	if len(mailer.sent) != 1 || mailer.sent[0] != "park@example.com:welcome" {
		t.Fatalf("sent %v", mailer.sent)
	}
	if _, _, err := svc.Signup("kim@example.com"); !errors.Is(err, ErrDuplicate) {
		t.Fatalf("duplicate: %v", err)
	}
	if _, _, err := svc.Signup("kim"); !errors.Is(err, ErrInvalidEmail) {
		t.Fatalf("invalid: %v", err)
	}
}

func TestMailFailureKeepsTheUser(t *testing.T) {
	store := memoryStore{}
	_, sent, err := NewSignupService(store, &fakeMailer{}, signupAt).Signup("choi@example.com")
	if err != nil || sent {
		t.Fatalf("sent=%v err=%v", sent, err)
	}
	if _, ok := store["choi@example.com"]; !ok {
		t.Fatal("user lost")
	}
}
