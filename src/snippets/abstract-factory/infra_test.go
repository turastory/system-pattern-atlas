package abstractfactory

import (
	"errors"
	"fmt"
	"testing"
)

// drain uploads n files on host a, then lets the hosts' workers take jobs in turn.
func drain(t *testing.T, a, b App, n int) (done, failed int) {
	t.Helper()
	for i := range n {
		if err := a.Upload(fmt.Sprintf("upload-%02d", i), []byte("image")); err != nil {
			t.Fatal(err)
		}
	}
	for {
		took := false
		for _, host := range []App{a, b} {
			ok, err := host.Work()
			if !ok {
				continue
			}
			took = true
			if errors.Is(err, ErrNotFound) {
				failed++
			} else if err != nil {
				t.Fatal(err)
			} else {
				done++
			}
		}
		if !took {
			return done, failed
		}
	}
}

func TestOneFamilyPerHost(t *testing.T) {
	endpoint := NewEndpoint()
	cloudA, cloudB := NewApp(Cloud{endpoint}), NewApp(Cloud{endpoint})
	if done, failed := drain(t, cloudA, cloudB, 20); done != 20 || failed != 0 {
		t.Fatalf("cloud: done %d, failed %d", done, failed)
	}
	if done, failed := drain(t, NewApp(NewLocal()), NewApp(NewLocal()), 20); done != 20 || failed != 0 {
		t.Fatalf("local: done %d, failed %d", done, failed)
	}
}

// Built product by product, a local blob store can end up next to the shared queue.
func TestMixedFamiliesLoseJobs(t *testing.T) {
	endpoint := NewEndpoint()
	a := App{Blob: NewLocal().BlobStore(), Queue: Cloud{endpoint}.Queue()}
	b := App{Blob: NewLocal().BlobStore(), Queue: Cloud{endpoint}.Queue()}
	if done, failed := drain(t, a, b, 20); done != 10 || failed != 10 {
		t.Fatalf("mixed: done %d, failed %d", done, failed)
	}
}
