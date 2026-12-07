package resourcerequestslimits

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestParseCPUMax(t *testing.T) {
	cases := []struct {
		text  string
		cpus  float64
		limit bool
	}{
		// A 500m limit with the default 100 ms period.
		{"50000 100000", 0.5, true},
		{"150000 100000", 1.5, true},
		{"max 100000", 0, false},
	}
	for _, c := range cases {
		m, err := ParseCPUMax(c.text)
		if err != nil {
			t.Fatalf("%q: %v", c.text, err)
		}
		cpus, limit := m.CPUs()
		if cpus != c.cpus || limit != c.limit {
			t.Errorf("%q: %v %v, want %v %v", c.text, cpus, limit, c.cpus, c.limit)
		}
	}
	for _, bad := range []string{"", "50000", "x 100000", "50000 0"} {
		if _, err := ParseCPUMax(bad); err == nil {
			t.Errorf("%q: want an error", bad)
		}
	}
}

const statText = `usage_usec 8123400
user_usec 7000000
system_usec 1123400
core_sched.force_idle_usec 0
nr_periods 600
nr_throttled 42
throttled_usec 2100000
nr_bursts 0
burst_usec 0`

func TestCPUStatCountsThrottling(t *testing.T) {
	before, err := ParseCPUStat("usage_usec 123400\nnr_periods 0\nnr_throttled 0\nthrottled_usec 0")
	if err != nil {
		t.Fatal(err)
	}
	after, err := ParseCPUStat(statText)
	if err != nil {
		t.Fatal(err)
	}
	d := after.Since(before)
	want := CPUStat{UsageUsec: 8_000_000, NrPeriods: 600, NrThrottled: 42, ThrottledUsec: 2_100_000}
	if d != want {
		t.Fatalf("got %+v, want %+v", d, want)
	}
	if got := d.ThrottledShare(); got != 0.07 {
		t.Errorf("share %v, want 0.07", got)
	}
	if (CPUStat{}).ThrottledShare() != 0 {
		t.Error("no periods should mean no throttling")
	}
}

func TestReadServesTheCgroup(t *testing.T) {
	dir := t.TempDir()
	files := map[string]string{
		"cpu.max":        "50000 100000\n",
		"cpu.stat":       statText + "\n",
		"memory.max":     "67108864\n",
		"memory.current": "1048576\n",
	}
	for name, text := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	rec := httptest.NewRecorder()
	Handler(dir).ServeHTTP(rec, httptest.NewRequest("GET", "/cgroup", nil))
	var snap Snapshot
	if err := json.NewDecoder(rec.Body).Decode(&snap); err != nil {
		t.Fatal(err)
	}
	if snap.CPUMax.QuotaUsec != 50_000 || snap.MemoryMax != 64<<20 || snap.CPUStat.NrThrottled != 42 {
		t.Errorf("got %+v", snap)
	}
	if snap.GOMAXPROCS < 1 {
		t.Errorf("GOMAXPROCS %d", snap.GOMAXPROCS)
	}

	if err := os.WriteFile(filepath.Join(dir, "memory.max"), []byte("max\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if snap, err := Read(dir); err != nil || snap.MemoryMax != -1 {
		t.Errorf("no memory limit: %+v %v", snap, err)
	}
	if err := os.Remove(filepath.Join(dir, "cpu.stat")); err != nil {
		t.Fatal(err)
	}
	rec = httptest.NewRecorder()
	Handler(dir).ServeHTTP(rec, httptest.NewRequest("GET", "/cgroup", nil))
	if rec.Code != 500 {
		t.Errorf("missing cpu.stat: status %d", rec.Code)
	}
}
