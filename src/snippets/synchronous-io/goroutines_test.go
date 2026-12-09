package synchronousio

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"runtime"
	"sync/atomic"
	"syscall"
	"testing"
	"time"
)

// record prints a RECORD line for research/verify/synchronous-io/run.sh when SIO_RECORD is set.
func record(key, format string, args ...any) {
	if os.Getenv("SIO_RECORD") != "" {
		fmt.Printf("RECORD %s\t%s\n", key, fmt.Sprintf(format, args...))
	}
}

func metric(t *testing.T, read func() (uint64, bool)) uint64 {
	t.Helper()
	v, ok := read()
	if !ok {
		t.Skip("needs the Go 1.26 runtime/metrics scheduler counts")
	}
	return v
}

// waitFor polls a count until it holds; the deadline only turns a hang into a failure.
func waitFor(t *testing.T, what string, ok func() bool) {
	t.Helper()
	deadline := time.Now().Add(30 * time.Second)
	for !ok() {
		if time.Now().After(deadline) {
			t.Fatalf("gave up waiting for %s", what)
		}
		runtime.Gosched()
		time.Sleep(time.Millisecond)
	}
}

func TestNetworkWaitHoldsNoThread(t *testing.T) {
	// 100 stays under the listen backlog of 128 (kern.ipc.somaxconn on the recording Mac, recorded
	// in results.tsv), so no connection waits in the operating system's accept queue.
	const calls = 100
	var held atomic.Int64
	release := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		held.Add(1)
		<-release
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	var released atomic.Bool
	releaseAll := func() {
		if released.CompareAndSwap(false, true) {
			close(release)
		}
	}
	defer releaseAll() // runs before server.Close, which waits for the handlers
	client := &http.Client{Transport: &http.Transport{}, Timeout: time.Minute}

	before := metric(t, Threads)
	done := make(chan error, 1)
	go func() { done <- Fanout(context.Background(), client, server.URL, calls) }()
	waitFor(t, "every handler to hold its call", func() bool { return held.Load() == calls })
	during := metric(t, Threads)
	waiting := metric(t, Waiting)
	releaseAll()
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	record("go_network_wait", "calls=%d threads_before=%d threads_during=%d goroutines_waiting=%d gomaxprocs=%d",
		calls, before, during, waiting, runtime.GOMAXPROCS(0))
	// Each call is two goroutines (client and handler) blocked at once: 400 waiting goroutines.
	if waiting < 2*calls {
		t.Errorf("waiting goroutines = %d, want at least %d", waiting, 2*calls)
	}
	// The waiting goroutines hold no thread: far fewer new threads than calls.
	// Up to GOMAXPROCS threads can be running goroutines while the calls start, so they are allowed on top.
	if during > before+uint64(runtime.GOMAXPROCS(0))+calls/10 {
		t.Errorf("threads went from %d to %d for %d calls parked on the network", before, during, calls)
	}
}

func TestBlockingSyscallHoldsAThread(t *testing.T) {
	const readers = 50
	fds := make([][2]int, readers)
	for i := range fds {
		if err := syscall.Pipe(fds[i][:]); err != nil {
			t.Fatal(err)
		}
	}
	defer func() {
		for _, p := range fds {
			syscall.Close(p[0])
			syscall.Close(p[1])
		}
	}()
	before := metric(t, Threads)
	inBefore := metric(t, InSyscall)
	done := make(chan error, readers)
	for _, p := range fds {
		go func(fd int) {
			// A raw read on a blocking pipe: the runtime poller is not involved.
			_, err := syscall.Read(fd, make([]byte, 1))
			done <- err
		}(p[0])
	}
	waitFor(t, "every reader to block in read(2)", func() bool {
		n, _ := InSyscall()
		return n >= inBefore+readers
	})
	during := metric(t, Threads)
	inSyscall := metric(t, InSyscall)
	for _, p := range fds {
		if _, err := syscall.Write(p[1], []byte{1}); err != nil {
			t.Fatal(err)
		}
	}
	for range readers {
		if err := <-done; err != nil {
			t.Fatal(err)
		}
	}
	record("go_blocking_syscall", "readers=%d threads_before=%d threads_during=%d goroutines_in_syscall=%d gomaxprocs=%d",
		readers, before, during, inSyscall, runtime.GOMAXPROCS(0))
	// Every blocked reader keeps an OS thread of its own.
	if during < readers {
		t.Errorf("threads = %d while %d goroutines block in read(2)", during, readers)
	}
}

func TestLimitBoundsCallsInFlight(t *testing.T) {
	const jobs, slots = 10, 3
	limit := NewLimit(slots)
	var running, most atomic.Int64
	gate := make(chan struct{})
	done := make(chan error, jobs)
	for range jobs {
		go func() {
			done <- limit.Do(context.Background(), func() error {
				now := running.Add(1)
				for {
					old := most.Load()
					if now <= old || most.CompareAndSwap(old, now) {
						break
					}
				}
				<-gate
				running.Add(-1)
				return nil
			})
		}()
	}
	waitFor(t, "every slot to be taken", func() bool { return running.Load() == slots })

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := limit.Do(ctx, func() error { return nil }); !errors.Is(err, context.Canceled) {
		t.Fatalf("full limit with a cancelled context = %v, want context.Canceled", err)
	}
	for range jobs {
		gate <- struct{}{}
	}
	for range jobs {
		if err := <-done; err != nil {
			t.Fatal(err)
		}
	}
	if most.Load() != slots {
		t.Fatalf("calls in flight peaked at %d, want %d", most.Load(), slots)
	}
}
