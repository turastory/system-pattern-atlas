package incident

import (
	"strings"
	"testing"
	"time"
)

func clock() func() time.Time {
	t := time.Date(2026, 12, 7, 14, 0, 0, 0, time.UTC)
	return func() time.Time { t = t.Add(time.Minute); return t }
}

func TestOneOwnerPerTask(t *testing.T) {
	b := NewBoard("mary", clock())
	if err := b.Assign("mary", "check recent deploys", "sabrina"); err != nil {
		t.Fatal(err)
	}
	if err := b.Assign("mary", "check recent deploys", "robin"); err == nil {
		t.Fatal("a second owner for the same task was accepted")
	}
	if err := b.Assign("robin", "read logs", "robin"); err == nil {
		t.Fatal("someone other than the commander assigned a task")
	}
}

func TestOneChangeAtATimeWithApproval(t *testing.T) {
	b := NewBoard("mary", clock())
	if err := b.StartChange("malcolm", "malcolm", "set CPU affinity"); err == nil {
		t.Fatal("a change without the commander's approval was accepted")
	}
	if err := b.StartChange("mary", "sabrina", "rollback"); err != nil {
		t.Fatal(err)
	}
	err := b.StartChange("mary", "robin", "restart")
	if err == nil || !strings.Contains(err.Error(), "sabrina is already running rollback") {
		t.Fatalf("second change: %v", err)
	}
	b.EndChange("sabrina", "done")
	if err := b.StartChange("mary", "robin", "restart"); err != nil {
		t.Fatal(err)
	}
}

func TestQuestionsGoToTheCommsLead(t *testing.T) {
	b := NewBoard("mary", clock())
	if got := b.WhoAnswers(); got != "mary" {
		t.Fatalf("WhoAnswers = %s, want the commander", got)
	}
	if err := b.SetComms("mary", "josephine"); err != nil {
		t.Fatal(err)
	}
	if got := b.WhoAnswers(); got != "josephine" {
		t.Fatalf("WhoAnswers = %s, want the comms lead", got)
	}
}

func TestHandoffNeedsAcknowledgement(t *testing.T) {
	b := NewBoard("mary", clock())
	if err := b.OfferCommand("mary", "il-seong"); err != nil {
		t.Fatal(err)
	}
	if got := b.Commander(); got != "mary" {
		t.Fatalf("command moved before acknowledgement: %s", got)
	}
	if err := b.Acknowledge("zara"); err == nil {
		t.Fatal("someone who was not offered command took it")
	}
	if err := b.Acknowledge("il-seong"); err != nil {
		t.Fatal(err)
	}
	if got := b.Commander(); got != "il-seong" {
		t.Fatalf("Commander = %s", got)
	}
	if err := b.Assign("mary", "read logs", "robin"); err == nil {
		t.Fatal("the old commander still assigned work")
	}
	if n := len(b.Timeline()); n != 3 {
		t.Fatalf("timeline has %d entries, want 3", n)
	}
}
