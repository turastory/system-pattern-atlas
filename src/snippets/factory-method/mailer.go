// Package factorymethod shows Factory Method in Go. Notifier's operations ask its NewMailer
// field (the factory method) for a Mailer instead of building one; New is the factory function
// production code puts there. New returns the Mailer interface, so only New names SMTPMailer and
// SendAPIMailer: a new required field or a new provider changes New, not the senders.
package factorymethod

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// Mailer is the product the senders use.
type Mailer interface {
	Send(ctx context.Context, to, subject string) error
}

// Config is loaded once at startup.
type Config struct {
	Provider    string // "smtp" (default) or "sendapi"
	From        string
	SMTPHost    string
	SMTPPort    int
	SMTPTimeout time.Duration
	SendAPIURL  string
}

// SMTPMailer writes one message per TCP connection. Timeout is required. A composite literal
// that leaves it out still compiles with Timeout 0, so New is the only place that builds one.
type SMTPMailer struct {
	Host    string
	Port    int
	From    string
	Timeout time.Duration
}

func (m *SMTPMailer) Send(ctx context.Context, to, subject string) error {
	if m.Timeout <= 0 {
		return errors.New("smtp: Timeout must be positive")
	}
	dialer := net.Dialer{Timeout: m.Timeout}
	conn, err := dialer.DialContext(ctx, "tcp", net.JoinHostPort(m.Host, strconv.Itoa(m.Port)))
	if err != nil {
		return fmt.Errorf("smtp: %w", err)
	}
	defer conn.Close()
	if err := conn.SetDeadline(time.Now().Add(m.Timeout)); err != nil {
		return fmt.Errorf("smtp: %w", err)
	}
	_, err = fmt.Fprintf(conn, "FROM %s\nTO %s\nSUBJECT %s\n", m.From, to, subject)
	return err
}

// SendAPIMailer posts each message to an HTTP mail API.
type SendAPIMailer struct {
	URL  string
	From string
}

func (m *SendAPIMailer) Send(ctx context.Context, to, subject string) error {
	form := url.Values{"from": {m.From}, "to": {to}, "subject": {subject}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.URL, nil)
	if err != nil {
		return fmt.Errorf("sendapi: %w", err)
	}
	req.URL.RawQuery = form.Encode()
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return fmt.Errorf("sendapi: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusAccepted {
		return fmt.Errorf("sendapi: status %d", res.StatusCode)
	}
	return nil
}

// New is the factory: it returns the interface, so callers never name a concrete type.
func New(cfg Config) Mailer {
	if cfg.Provider == "sendapi" {
		return &SendAPIMailer{URL: cfg.SendAPIURL, From: cfg.From}
	}
	return &SMTPMailer{Host: cfg.SMTPHost, Port: cfg.SMTPPort, From: cfg.From, Timeout: cfg.SMTPTimeout}
}

// Notifier is the creator. Production wiring sets NewMailer to New; a test sets a function that
// returns a fake.
type Notifier struct {
	Config    Config
	NewMailer func(Config) Mailer
}

func (n Notifier) SendWelcome(ctx context.Context, to string) error {
	return n.NewMailer(n.Config).Send(ctx, to, "Welcome")
}

func (n Notifier) SendInvoice(ctx context.Context, to string) error {
	return n.NewMailer(n.Config).Send(ctx, to, "Your invoice")
}
