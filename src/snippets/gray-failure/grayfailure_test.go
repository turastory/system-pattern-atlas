package grayfailure

import (
	"testing"
	"time"
)

func TestHealthCheckOnlySeesTheProbe(t *testing.T) {
	c := NewActiveHealthCheck(3, 2)
	for i := 0; i < 10; i++ {
		c.Record(true) // /healthz answers 200 while /checkout fails
	}
	if !c.Healthy {
		t.Fatal("host left although every probe passed")
	}
	for i := 0; i < 3; i++ {
		c.Record(false)
	}
	if c.Healthy {
		t.Fatal("host still in after 3 failed probes")
	}
}

func TestOutlierDetectorEjectsAfterThree5xx(t *testing.T) {
	d := NewOutlierDetector([]string{"a", "b", "c"}, OutlierConfig{3, 30 * time.Second, 50})
	now := time.Unix(0, 0)
	d.Record("b", 503, now)
	d.Record("b", 503, now)
	if d.IsEjected("b", now) {
		t.Fatal("ejected too early")
	}
	if !d.Record("b", 503, now) || !d.IsEjected("b", now.Add(29*time.Second)) {
		t.Fatal("not ejected for 30 s after 3 errors")
	}
	if d.IsEjected("b", now.Add(30*time.Second)) {
		t.Fatal("still ejected after 30 s")
	}
	for i := 0; i < 3; i++ {
		d.Record("a", 503, now)
	}
	if d.IsEjected("a", now) {
		t.Fatal("ejected more than 50% of hosts")
	}
}
