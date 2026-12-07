package factorymethod

import (
	"context"
	"testing"
	"time"
)

type fakeMailer struct{ sent []string }

func (f *fakeMailer) Send(_ context.Context, to, subject string) error {
	f.sent = append(f.sent, to+"|"+subject)
	return nil
}

func TestNotifierSendsThroughTheFactoryMethod(t *testing.T) {
	fake := &fakeMailer{}
	n := Notifier{NewMailer: func(Config) Mailer { return fake }}
	ctx := context.Background()
	if err := n.SendWelcome(ctx, "kim@example.com"); err != nil {
		t.Fatal(err)
	}
	if err := n.SendInvoice(ctx, "kim@example.com"); err != nil {
		t.Fatal(err)
	}
	want := []string{"kim@example.com|Welcome", "kim@example.com|Your invoice"}
	if len(fake.sent) != 2 || fake.sent[0] != want[0] || fake.sent[1] != want[1] {
		t.Fatalf("sent %q, want %q", fake.sent, want)
	}
}

func TestNewBuildsTheConfiguredProduct(t *testing.T) {
	cfg := Config{From: "shop@example.com", SMTPHost: "relay", SMTPPort: 2525, SMTPTimeout: time.Second}
	smtp, ok := New(cfg).(*SMTPMailer)
	if !ok || *smtp != (SMTPMailer{Host: "relay", Port: 2525, From: "shop@example.com", Timeout: time.Second}) {
		t.Fatalf("New(smtp) = %#v", New(cfg))
	}
	cfg.Provider, cfg.SendAPIURL = "sendapi", "https://mail.example.com/send"
	api, ok := New(cfg).(*SendAPIMailer)
	if !ok || *api != (SendAPIMailer{URL: "https://mail.example.com/send", From: "shop@example.com"}) {
		t.Fatalf("New(sendapi) = %#v", New(cfg))
	}
}

func TestSMTPMailerRejectsAMissingTimeout(t *testing.T) {
	m := &SMTPMailer{Host: "relay", Port: 2525, From: "shop@example.com"}
	if err := m.Send(context.Background(), "kim@example.com", "Welcome"); err == nil {
		t.Fatal("want an error for Timeout 0")
	}
}
