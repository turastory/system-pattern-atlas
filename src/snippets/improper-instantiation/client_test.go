package instantiation

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
)

func server(t *testing.T) (*httptest.Server, *ConnCounter) {
	t.Helper()
	var conns ConnCounter
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))
	srv.Config.ConnState = conns.Hook
	srv.Start()
	t.Cleanup(srv.Close)
	return srv, &conns
}

func TestNewClientPerRequestOpensAConnectionPerRequest(t *testing.T) {
	srv, conns := server(t)
	for i := 0; i < 20; i++ {
		if _, err := GetWithNewClient(context.Background(), srv.URL); err != nil {
			t.Fatal(err)
		}
	}
	if got := conns.Accepted(); got != 20 {
		t.Fatalf("accepted %d connections, want 20", got)
	}
}

func TestSharedClientReusesOneConnection(t *testing.T) {
	srv, conns := server(t)
	f := NewFetcher(NewClient())
	for i := 0; i < 20; i++ {
		body, err := f.Get(context.Background(), srv.URL)
		if err != nil || string(body) != "ok" {
			t.Fatalf("%q %v", body, err)
		}
	}
	if got := conns.Accepted(); got != 1 {
		t.Fatalf("accepted %d connections, want 1", got)
	}
}

func TestSharedClientIsSafeForConcurrentUse(t *testing.T) {
	srv, _ := server(t)
	f := NewFetcher(NewClient())
	var wg sync.WaitGroup
	errs := make(chan error, 8*5)
	for w := 0; w < 8; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 5; i++ {
				if _, err := f.Get(context.Background(), srv.URL); err != nil {
					errs <- err
				}
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
}

func TestNonOKStatusIsAnError(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	t.Cleanup(srv.Close)
	if _, err := NewFetcher(NewClient()).Get(context.Background(), srv.URL); err == nil {
		t.Fatal("want an error for 404")
	}
}
