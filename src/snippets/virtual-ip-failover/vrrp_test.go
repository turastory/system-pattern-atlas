package vrrp

import (
	"testing"
	"time"
)

func TestTimersFollowRFC9568(t *testing.T) {
	if got := SkewTime(100, time.Second); got != 609375*time.Microsecond {
		t.Fatalf("skew %v", got)
	}
	if got := ActiveDownInterval(100, time.Second); got != 3609375*time.Microsecond {
		t.Fatalf("down interval %v", got)
	}
	if ActiveDownInterval(254, time.Second) >= ActiveDownInterval(100, time.Second) {
		t.Fatal("a higher priority must wait less")
	}
}

func TestBackupTakesOverWhenAdvertsStop(t *testing.T) {
	start := time.Unix(0, 0)
	b := &Backup{Priority: 100, Preempt: true}
	b.Start(start, time.Second)
	for i := 1; i <= 5; i++ {
		b.Advert(start.Add(time.Duration(i)*time.Second), 150, time.Second)
	}
	last := start.Add(5 * time.Second)
	if b.Expired(last.Add(3600 * time.Millisecond)) {
		t.Fatal("expired before Active_Down_Interval")
	}
	if !b.Expired(last.Add(3610 * time.Millisecond)) {
		t.Fatal("still waiting after Active_Down_Interval")
	}
}

func TestPriorityZeroShortensTheWaitToSkewTime(t *testing.T) {
	start := time.Unix(0, 0)
	b := &Backup{Priority: 100, Preempt: true}
	b.Start(start, time.Second)
	b.Advert(start.Add(time.Second), 0, time.Second)
	if !b.Expired(start.Add(time.Second + 610*time.Millisecond)) {
		t.Fatal("priority 0 must end the wait after Skew_Time")
	}
}

func TestLowerPriorityAdvertsDoNotHoldAPreemptingBackup(t *testing.T) {
	start := time.Unix(0, 0)
	b := &Backup{Priority: 150, Preempt: true}
	b.Start(start, time.Second)
	for i := 1; i <= 5; i++ {
		b.Advert(start.Add(time.Duration(i)*time.Second), 100, time.Second)
	}
	if !b.Expired(start.Add(3500 * time.Millisecond)) {
		t.Fatal("lower priority adverts must not reset the timer")
	}
}
