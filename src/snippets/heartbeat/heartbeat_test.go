package heartbeat

import (
	"math"
	"testing"
	"time"
)

var t0 = time.Date(2026, 12, 5, 0, 0, 0, 0, time.UTC)

func at(ms int) time.Time { return t0.Add(time.Duration(ms) * time.Millisecond) }

func TestTimeoutDetectorSuspectsAfterTheTimeout(t *testing.T) {
	d := &TimeoutDetector{Timeout: 300 * time.Millisecond}
	if !d.Available(at(0)) {
		t.Fatal("trusted before the first heartbeat")
	}
	d.Heartbeat(at(0))
	if !d.Available(at(300)) {
		t.Fatal("still trusted at exactly the timeout")
	}
	if d.Available(at(301)) {
		t.Fatal("suspected after the timeout")
	}
	d.Heartbeat(at(400))
	if !d.Available(at(500)) {
		t.Fatal("trusted again after a new heartbeat")
	}
}

func TestPhiFollowsTheNormalTail(t *testing.T) {
	// One standard deviation past the mean leaves about 15.9% later: φ about 0.80.
	if got := PhiOf(110, 100, 10); math.Abs(got-0.7995) > 0.001 {
		t.Fatalf("PhiOf(110, 100, 10) = %v", got)
	}
	// φ = 1, 2, 3 are 10%, 1%, 0.1% tails.
	for phi, z := range map[float64]float64{1: 1.2816, 2: 2.3263, 3: 3.0902} {
		if got := PhiOf(100+z*10, 100, 10); math.Abs(got-phi) > 0.01 {
			t.Fatalf("phi at z=%v: %v, want %v", z, got, phi)
		}
	}
}

func TestPhiDetectorWidensItsToleranceOnAJitteryLink(t *testing.T) {
	steady, _ := NewPhiDetector(8, 100, 10*time.Millisecond)
	jittery, _ := NewPhiDetector(8, 100, 10*time.Millisecond)
	for i := 0; i <= 100; i++ {
		steady.Heartbeat(at(i * 100))
		jitter := []int{0, 60, -40, 30, -50}[i%5]
		jittery.Heartbeat(at(i*100 + jitter))
	}
	lastSteady, lastJittery := at(10_000), at(10_000)
	if steady.Available(lastSteady.Add(200 * time.Millisecond)) {
		t.Fatal("a steady link suspects after 200 ms of silence")
	}
	if !jittery.Available(lastJittery.Add(200 * time.Millisecond)) {
		t.Fatal("a jittery link still trusts after 200 ms of silence")
	}
	if _, err := NewPhiDetector(8, 0, 0); err == nil {
		t.Fatal("windowSize 0 is rejected")
	}
}
