package usemethod

import (
	"testing"
	"testing/fstest"
	"time"
)

func cgroup(usage, periods, throttled, cpuSome, memCurrent, memSome, oomKills string) fstest.MapFS {
	file := func(s string) *fstest.MapFile { return &fstest.MapFile{Data: []byte(s)} }
	return fstest.MapFS{
		"cpu.max":  file("100000 100000\n"),
		"cpu.stat": file("usage_usec " + usage + "\nuser_usec 1\nsystem_usec 1\nnr_periods " + periods + "\nnr_throttled " + throttled + "\nthrottled_usec 0\nnr_bursts 0\nburst_usec 0\n"),
		"cpu.pressure": file("some avg10=0.00 avg60=0.00 avg300=0.00 total=" + cpuSome +
			"\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0\n"),
		"memory.pressure": file("some avg10=0.00 avg60=0.00 avg300=0.00 total=" + memSome +
			"\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0\n"),
		"memory.current": file(memCurrent + "\n"),
		"memory.max":     file("67108864\n"),
		"memory.events":  file("low 0\nhigh 0\nmax 3\noom 1\noom_kill " + oomKills + "\noom_group_kill 0\n"),
	}
}

func TestCPUSeparatesUtilizationFromThrottling(t *testing.T) {
	t0 := time.Unix(0, 0)
	// 10 s apart under a 1-CPU quota: 6.4 s of CPU, 40 of 100 periods throttled, 5 s of waiting.
	a, err := Read(cgroup("1000000", "10", "0", "0", "1000", "0", "0"), t0)
	if err != nil {
		t.Fatal(err)
	}
	b, err := Read(cgroup("7400000", "110", "40", "5000000", "1000", "0", "0"), t0.Add(10*time.Second))
	if err != nil {
		t.Fatal(err)
	}
	got := CPU(a, b)
	if got.Utilization != 0.64 || got.Saturation != 0.4 || got.Pressure != 0.5 {
		t.Fatalf("CPU = %+v, want utilization 0.64, saturation 0.4, pressure 0.5", got)
	}
}

func TestMemoryCountsOOMKills(t *testing.T) {
	t0 := time.Unix(0, 0)
	a, _ := Read(cgroup("0", "0", "0", "0", "8388608", "0", "0"), t0)
	b, _ := Read(cgroup("0", "0", "0", "0", "33554432", "250000", "1"), t0.Add(time.Second))
	got := Memory(a, b)
	if got.Utilization != 0.5 || got.Saturation != 0.25 || got.Errors != 1 {
		t.Fatalf("Memory = %+v, want utilization 0.5, saturation 0.25, errors 1", got)
	}
}

func TestPoolAtFullUtilizationShowsSaturationInTheQueue(t *testing.T) {
	busy := []PoolSample{{4, 4, 0}, {4, 4, 1}, {4, 4, 0}, {4, 4, 3}}
	jammed := []PoolSample{{4, 4, 40}, {4, 4, 80}, {4, 4, 120}, {4, 4, 160}}
	b, j := Pool(busy, 0), Pool(jammed, 12)
	if b.Utilization != 1 || j.Utilization != 1 {
		t.Fatalf("utilization %v and %v, want 1 for both", b.Utilization, j.Utilization)
	}
	if b.Saturation != 1 || j.Saturation != 100 || j.Errors != 12 {
		t.Fatalf("saturation %v and %v, errors %d; want 1, 100 and 12", b.Saturation, j.Saturation, j.Errors)
	}
}

func TestParseCPUMaxReadsNoLimit(t *testing.T) {
	quota, period, err := ParseCPUMax("max 100000\n")
	if err != nil || quota != 0 || period != 100000 {
		t.Fatalf("ParseCPUMax = %d %d %v", quota, period, err)
	}
}
