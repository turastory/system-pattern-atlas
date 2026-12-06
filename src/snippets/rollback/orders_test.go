package rollback

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestOlderReleaseCannotReadNewStatus(t *testing.T) {
	if _, err := V1.Decode("on_hold"); !errors.As(err, &ErrUnknownStatus{}) {
		t.Fatalf("v1 decoding on_hold: %v", err)
	}
	for _, r := range []Release{Prepare, V2} {
		if s, err := r.Decode("on_hold"); err != nil || s != "on_hold" {
			t.Fatalf("%s decoding on_hold: %q %v", r.Version, s, err)
		}
	}
}

func TestRollBackOnlyToAReleaseThatReadsEverything(t *testing.T) {
	if V2.SafeToRollBack(V1) {
		t.Fatal("v2 writes on_hold, which v1 cannot read")
	}
	if !V2.SafeToRollBack(Prepare) {
		t.Fatal("the prepare release reads on_hold")
	}
	if !Prepare.SafeToRollBack(V1) {
		t.Fatal("the prepare release writes only what v1 reads")
	}
}

func TestFlagFollowsTheFileAndKeepsTheLastValue(t *testing.T) {
	path := filepath.Join(t.TempDir(), "flags.json")
	write := func(s string) {
		if err := os.WriteFile(path, []byte(s), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write(`{"new-checkout": true}`)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	f := WatchFlag(ctx, path, "new-checkout", false, 10*time.Millisecond)
	if !f.On() {
		t.Fatal("initial read")
	}
	write(`{"new-checkout": false}`)
	time.Sleep(50 * time.Millisecond)
	if f.On() {
		t.Fatal("flag still on after the file turned it off")
	}
	write(`not json`)
	time.Sleep(50 * time.Millisecond)
	if f.On() {
		t.Fatal("a broken file must keep the last value")
	}
}
