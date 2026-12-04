package hlc

import (
	"errors"
	"testing"
	"time"
)

func fixed(ns int64) func() int64 { return func() int64 { return ns } }

func TestReceiveAfterSendWhenReceiverIsBehind(t *testing.T) {
	sender := New(fixed(120), 0)
	now := int64(110)
	receiver := New(func() int64 { return now }, 0)

	sent := sender.Now()
	got, err := receiver.Receive(sent)
	if err != nil {
		t.Fatal(err)
	}
	if want := (Timestamp{L: 120, C: 1}); got != want {
		t.Fatalf("receive = %+v, want %+v", got, want)
	}
	if !sent.Before(got) {
		t.Fatalf("send %+v is not before receive %+v", sent, got)
	}

	now = 125
	if got, want := receiver.Now(), (Timestamp{L: 125, C: 0}); got != want {
		t.Fatalf("after the clock passes l: %+v, want %+v", got, want)
	}
}

func TestCountsEventsWithinOneTick(t *testing.T) {
	c := New(fixed(100), 0)
	c.Now()
	c.Now()
	if got, want := c.Now(), (Timestamp{L: 100, C: 2}); got != want {
		t.Fatalf("third event = %+v, want %+v", got, want)
	}
}

func TestRefusesMessageBeyondMaxOffset(t *testing.T) {
	c := New(fixed(140), 250)
	c.Now()
	_, err := c.Receive(Timestamp{L: 420})
	var offset *OffsetError
	if !errors.As(err, &offset) || offset.AheadBy != 280*time.Nanosecond {
		t.Fatalf("err = %v, want an OffsetError 280ns ahead", err)
	}
	if got, want := c.Now(), (Timestamp{L: 140, C: 1}); got != want {
		t.Fatalf("clock moved after a refused message: %+v, want %+v", got, want)
	}
}
