// Package dependencyinjection shows constructor injection in Go: SignupService takes its
// store, mailer and clock as interfaces, and main (the composition root) picks the
// implementations. Go interfaces are satisfied implicitly, so a test fake needs no declaration.
package dependencyinjection

import (
	"errors"
	"strings"
	"time"
)

const TrialDays = 14

type UserStore interface {
	Has(email string) (bool, error)
	Add(email string, trialEndsAt time.Time) error
}

type Mailer interface {
	Send(to, template string) (bool, error)
}

type Clock interface{ Now() time.Time }

var ErrInvalidEmail = errors.New("invalid email")
var ErrDuplicate = errors.New("duplicate")

type SignupService struct {
	store  UserStore
	mailer Mailer
	clock  Clock
}

func NewSignupService(store UserStore, mailer Mailer, clock Clock) *SignupService {
	return &SignupService{store: store, mailer: mailer, clock: clock}
}

// Signup stores the user with a trial end date and sends a welcome mail. A mail failure does
// not undo the signup; mailSent reports it.
func (s *SignupService) Signup(rawEmail string) (trialEndsAt time.Time, mailSent bool, err error) {
	email := strings.ToLower(strings.TrimSpace(rawEmail))
	if at := strings.Index(email, "@"); at <= 0 || at == len(email)-1 || strings.Count(email, "@") != 1 {
		return time.Time{}, false, ErrInvalidEmail
	}
	exists, err := s.store.Has(email)
	if err != nil {
		return time.Time{}, false, err
	}
	if exists {
		return time.Time{}, false, ErrDuplicate
	}
	ends := s.clock.Now().UTC().AddDate(0, 0, TrialDays)
	if err := s.store.Add(email, ends); err != nil {
		return time.Time{}, false, err
	}
	sent, err := s.mailer.Send(email, "welcome")
	return ends, sent && err == nil, nil
}

// SystemClock is the production Clock; only main should construct it.
type SystemClock struct{}

func (SystemClock) Now() time.Time { return time.Now() }
