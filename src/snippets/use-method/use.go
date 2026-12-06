// Package usemethod reads Utilization, Saturation and Errors of a container's CPU and memory
// from its cgroup v2 files, and of a connection pool from its own counts.
//
// For every resource, check utilization, saturation and errors (Brendan Gregg's USE method).
// Take two snapshots of the cgroup directory some time apart and compare them:
//
//	CPU utilization  Δ cpu.stat usage_usec / (elapsed × quota), quota from cpu.max
//	CPU saturation   Δ nr_throttled / Δ nr_periods (share of periods the quota ran out), and
//	                 Δ cpu.pressure "some" total / elapsed (share of time tasks waited for CPU)
//	Memory           memory.current / memory.max, Δ memory.pressure "some" total / elapsed,
//	                 Δ memory.events oom_kill
//
// The recorded use-method runs on this page read these files from outside the container
// (/sys/fs/cgroup/docker/<id> in the colima VM, Linux 6.8) with this package.
package usemethod

import (
	"bufio"
	"fmt"
	"io"
	"io/fs"
	"strconv"
	"strings"
	"time"
)

// Snapshot holds the cgroup v2 values USE needs, read at At.
type Snapshot struct {
	At time.Time
	// cpu.max: QuotaUsec of CPU time per PeriodUsec; QuotaUsec 0 means "max" (no limit).
	QuotaUsec, PeriodUsec int64
	// cpu.stat
	UsageUsec, NrPeriods, NrThrottled, ThrottledUsec int64
	// cpu.pressure and memory.pressure: total microseconds with at least one task stalled.
	CPUSomeUsec, MemSomeUsec int64
	// memory.current and memory.max (0 means "max").
	MemCurrent, MemMax int64
	// memory.events
	MemMaxEvents, OOMKills int64
}

// Read takes a Snapshot of the cgroup directory dir (os.DirFS("/sys/fs/cgroup") inside a
// container).
func Read(dir fs.FS, at time.Time) (Snapshot, error) {
	s := Snapshot{At: at}
	cpuMax, err := fs.ReadFile(dir, "cpu.max")
	if err != nil {
		return s, err
	}
	if s.QuotaUsec, s.PeriodUsec, err = ParseCPUMax(string(cpuMax)); err != nil {
		return s, err
	}
	stat, err := keyed(dir, "cpu.stat")
	if err != nil {
		return s, err
	}
	s.UsageUsec, s.NrPeriods, s.NrThrottled, s.ThrottledUsec = stat["usage_usec"], stat["nr_periods"], stat["nr_throttled"], stat["throttled_usec"]
	if s.CPUSomeUsec, err = someTotal(dir, "cpu.pressure"); err != nil {
		return s, err
	}
	if s.MemSomeUsec, err = someTotal(dir, "memory.pressure"); err != nil {
		return s, err
	}
	if s.MemCurrent, err = number(dir, "memory.current"); err != nil {
		return s, err
	}
	if s.MemMax, err = number(dir, "memory.max"); err != nil {
		return s, err
	}
	events, err := keyed(dir, "memory.events")
	if err != nil {
		return s, err
	}
	s.MemMaxEvents, s.OOMKills = events["max"], events["oom_kill"]
	return s, nil
}

// USE is one resource's three numbers between two snapshots. Utilization and the shares are
// fractions from 0 to 1.
type USE struct {
	// CPU: busy share of the quota. Memory: memory.current / memory.max at the second snapshot.
	Utilization float64
	// CPU: share of periods throttled. Memory: share of time with a task stalled on memory.
	Saturation float64
	// CPU: share of time with a task waiting for CPU (cpu.pressure some).
	Pressure float64
	// CPU: none. Memory: OOM kills in between.
	Errors int64
}

// CPU compares two snapshots. Without a quota, utilization is a share of one CPU.
func CPU(a, b Snapshot) USE {
	elapsed := float64(b.At.Sub(a.At).Microseconds())
	capacity := elapsed
	if b.QuotaUsec > 0 {
		capacity = elapsed * float64(b.QuotaUsec) / float64(b.PeriodUsec)
	}
	u := USE{
		Utilization: float64(b.UsageUsec-a.UsageUsec) / capacity,
		Pressure:    float64(b.CPUSomeUsec-a.CPUSomeUsec) / elapsed,
	}
	if periods := b.NrPeriods - a.NrPeriods; periods > 0 {
		u.Saturation = float64(b.NrThrottled-a.NrThrottled) / float64(periods)
	}
	return u
}

// Memory compares two snapshots. Without a limit, utilization is 0.
func Memory(a, b Snapshot) USE {
	u := USE{
		Saturation: float64(b.MemSomeUsec-a.MemSomeUsec) / float64(b.At.Sub(a.At).Microseconds()),
		Errors:     b.OOMKills - a.OOMKills,
	}
	if b.MemMax > 0 {
		u.Utilization = float64(b.MemCurrent) / float64(b.MemMax)
	}
	return u
}

// PoolSample is a connection pool's counts at one moment.
type PoolSample struct {
	InUse, Size, Waiting int
}

// Pool is the USE of a pool over samples taken at a fixed interval: mean share of connections
// in use, mean callers waiting for one, and acquire timeouts in the same time.
func Pool(samples []PoolSample, timeouts int64) USE {
	var u USE
	for _, s := range samples {
		u.Utilization += float64(s.InUse) / float64(s.Size)
		u.Saturation += float64(s.Waiting)
	}
	if n := float64(len(samples)); n > 0 {
		u.Utilization /= n
		u.Saturation /= n
	}
	u.Errors = timeouts
	return u
}

// ParseCPUMax reads cpu.max ("$MAX $PERIOD"); "max" gives quota 0.
func ParseCPUMax(text string) (quota, period int64, err error) {
	fields := strings.Fields(text)
	if len(fields) != 2 {
		return 0, 0, fmt.Errorf("cpu.max: %q", text)
	}
	if period, err = strconv.ParseInt(fields[1], 10, 64); err != nil {
		return 0, 0, err
	}
	if fields[0] == "max" {
		return 0, period, nil
	}
	quota, err = strconv.ParseInt(fields[0], 10, 64)
	return quota, period, err
}

// ParsePressure reads the "some" line's total (microseconds) from a PSI file.
func ParsePressure(r io.Reader) (int64, error) {
	sc := bufio.NewScanner(r)
	for sc.Scan() {
		fields := strings.Fields(sc.Text())
		if len(fields) == 0 || fields[0] != "some" {
			continue
		}
		for _, f := range fields[1:] {
			if v, ok := strings.CutPrefix(f, "total="); ok {
				return strconv.ParseInt(v, 10, 64)
			}
		}
	}
	return 0, fmt.Errorf("no some total")
}

func someTotal(dir fs.FS, name string) (int64, error) {
	f, err := dir.Open(name)
	if err != nil {
		return 0, err
	}
	defer f.Close()
	return ParsePressure(f)
}

func number(dir fs.FS, name string) (int64, error) {
	b, err := fs.ReadFile(dir, name)
	if err != nil {
		return 0, err
	}
	text := strings.TrimSpace(string(b))
	if text == "max" {
		return 0, nil
	}
	return strconv.ParseInt(text, 10, 64)
}

// keyed reads "key value" lines such as cpu.stat and memory.events.
func keyed(dir fs.FS, name string) (map[string]int64, error) {
	b, err := fs.ReadFile(dir, name)
	if err != nil {
		return nil, err
	}
	out := map[string]int64{}
	for _, line := range strings.Split(strings.TrimSpace(string(b)), "\n") {
		key, value, ok := strings.Cut(line, " ")
		if !ok {
			continue
		}
		if out[key], err = strconv.ParseInt(value, 10, 64); err != nil {
			return nil, fmt.Errorf("%s %s: %w", name, key, err)
		}
	}
	return out, nil
}
