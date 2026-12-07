// Package resourcerequestslimits reads what Kubernetes requests and limits became inside a Linux
// container on cgroup v2: cpu.max (the CPU limit as a quota per period), cpu.stat (how often the
// kernel throttled the container) and memory.max (the memory limit). The recorded runs on this page
// read their numbers through Read, served by the app at /cgroup.
//
// File formats: https://docs.kernel.org/admin-guide/cgroup-v2.html (cpu.max, cpu.stat, memory.max).
package resourcerequestslimits

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
)

// CPUMax is cpu.max, "$MAX $PERIOD" in microseconds. Quota is -1 when $MAX is "max" (no limit).
type CPUMax struct {
	QuotaUsec  int64 `json:"quota_usec"`
	PeriodUsec int64 `json:"period_usec"`
}

// ParseCPUMax reads "50000 100000" or "max 100000".
func ParseCPUMax(text string) (CPUMax, error) {
	fields := strings.Fields(text)
	if len(fields) != 2 {
		return CPUMax{}, fmt.Errorf("cpu.max: want two fields, got %q", text)
	}
	period, err := strconv.ParseInt(fields[1], 10, 64)
	if err != nil || period <= 0 {
		return CPUMax{}, fmt.Errorf("cpu.max: bad period %q", fields[1])
	}
	if fields[0] == "max" {
		return CPUMax{QuotaUsec: -1, PeriodUsec: period}, nil
	}
	quota, err := strconv.ParseInt(fields[0], 10, 64)
	if err != nil || quota <= 0 {
		return CPUMax{}, fmt.Errorf("cpu.max: bad quota %q", fields[0])
	}
	return CPUMax{QuotaUsec: quota, PeriodUsec: period}, nil
}

// CPUs is the limit in CPUs (quota / period), and false when there is none.
func (m CPUMax) CPUs() (float64, bool) {
	if m.QuotaUsec < 0 {
		return 0, false
	}
	return float64(m.QuotaUsec) / float64(m.PeriodUsec), true
}

// CPUStat holds the cpu.stat counters this page uses. The last three exist only when the cpu
// controller is enabled for the cgroup, and count only throttling by this cgroup's own limit.
type CPUStat struct {
	UsageUsec     int64 `json:"usage_usec"`
	NrPeriods     int64 `json:"nr_periods"`
	NrThrottled   int64 `json:"nr_throttled"`
	ThrottledUsec int64 `json:"throttled_usec"`
}

// ParseCPUStat reads the flat-keyed cpu.stat file and keeps the counters above.
func ParseCPUStat(text string) (CPUStat, error) {
	var s CPUStat
	fields := map[string]*int64{
		"usage_usec":     &s.UsageUsec,
		"nr_periods":     &s.NrPeriods,
		"nr_throttled":   &s.NrThrottled,
		"throttled_usec": &s.ThrottledUsec,
	}
	for _, line := range strings.Split(strings.TrimSpace(text), "\n") {
		key, value, ok := strings.Cut(line, " ")
		target, wanted := fields[key]
		if !ok || !wanted {
			continue
		}
		n, err := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
		if err != nil {
			return CPUStat{}, fmt.Errorf("cpu.stat %s: %w", key, err)
		}
		*target = n
	}
	return s, nil
}

// Since is the change from an earlier reading: what happened in between.
func (s CPUStat) Since(earlier CPUStat) CPUStat {
	return CPUStat{
		UsageUsec:     s.UsageUsec - earlier.UsageUsec,
		NrPeriods:     s.NrPeriods - earlier.NrPeriods,
		NrThrottled:   s.NrThrottled - earlier.NrThrottled,
		ThrottledUsec: s.ThrottledUsec - earlier.ThrottledUsec,
	}
}

// ThrottledShare is the share of enforcement periods in which the cgroup ran out of quota.
func (s CPUStat) ThrottledShare() float64 {
	if s.NrPeriods == 0 {
		return 0
	}
	return float64(s.NrThrottled) / float64(s.NrPeriods)
}

// Snapshot is one reading of a container's cgroup, plus the GOMAXPROCS the Go runtime chose.
// MemoryMax is -1 when memory.max is "max".
type Snapshot struct {
	CPUMax     CPUMax  `json:"cpu_max"`
	CPUStat    CPUStat `json:"cpu_stat"`
	MemoryMax  int64   `json:"memory_max"`
	MemoryNow  int64   `json:"memory_current"`
	GOMAXPROCS int     `json:"gomaxprocs"`
}

func readTrim(dir, name string) (string, error) {
	b, err := os.ReadFile(filepath.Join(dir, name))
	return strings.TrimSpace(string(b)), err
}

func readBytes(dir, name string) (int64, error) {
	text, err := readTrim(dir, name)
	if err != nil {
		return 0, err
	}
	if text == "max" {
		return -1, nil
	}
	return strconv.ParseInt(text, 10, 64)
}

// Read takes a Snapshot of the cgroup directory dir; inside a container that is /sys/fs/cgroup.
func Read(dir string) (Snapshot, error) {
	var snap Snapshot
	text, err := readTrim(dir, "cpu.max")
	if err != nil {
		return snap, err
	}
	if snap.CPUMax, err = ParseCPUMax(text); err != nil {
		return snap, err
	}
	if text, err = readTrim(dir, "cpu.stat"); err != nil {
		return snap, err
	}
	if snap.CPUStat, err = ParseCPUStat(text); err != nil {
		return snap, err
	}
	if snap.MemoryMax, err = readBytes(dir, "memory.max"); err != nil {
		return snap, err
	}
	if snap.MemoryNow, err = readBytes(dir, "memory.current"); err != nil {
		return snap, err
	}
	snap.GOMAXPROCS = runtime.GOMAXPROCS(0)
	return snap, nil
}

// Handler serves Read(dir) as JSON, so a load test can read cpu.stat before and after a run.
func Handler(dir string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		snap, err := Read(dir)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(snap)
	})
}
