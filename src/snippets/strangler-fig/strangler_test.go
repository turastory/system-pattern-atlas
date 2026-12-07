package stranglerfig

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync"
	"sync/atomic"
	"testing"
)

// system answers with its name and counts the orders it created.
func system(t *testing.T, name string, created *atomic.Int64) *url.URL {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			created.Add(1)
		}
		w.Write([]byte(name))
	}))
	t.Cleanup(srv.Close)
	u, err := url.Parse(srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func send(h http.Handler, method, path string) (int, string) {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
	return rec.Code, rec.Body.String()
}

func TestMovesOneEndpointAtATime(t *testing.T) {
	var legacyOrders, modernOrders atomic.Int64
	f := New(system(t, "legacy", &legacyOrders), system(t, "modern", &modernOrders))
	if _, by := send(f, "GET", "/catalog/1"); by != "legacy" {
		t.Fatalf("step 0: %s", by)
	}
	f.Move(Rule{Method: "GET", Path: "/catalog/"})
	f.Move(Rule{Method: "GET", Path: "/orders/"})
	for path, want := range map[string]string{"/catalog/1": "modern", "/orders/7": "modern", "/customers/3": "legacy"} {
		if _, by := send(f, "GET", path); by != want {
			t.Fatalf("%s: %s, want %s", path, by, want)
		}
	}
	if _, by := send(f, "POST", "/orders"); by != "legacy" {
		t.Fatalf("POST /orders: %s", by)
	}
}

func TestRollbackSendsTheLastEndpointBack(t *testing.T) {
	var legacyOrders, modernOrders atomic.Int64
	f := New(system(t, "legacy", &legacyOrders), system(t, "modern", &modernOrders))
	f.Move(Rule{Method: "POST", Path: "/orders", Exact: true})
	send(f, "POST", "/orders")
	f.Rollback()
	send(f, "POST", "/orders")
	if legacyOrders.Load() != 1 || modernOrders.Load() != 1 {
		t.Fatalf("legacy %d, modern %d", legacyOrders.Load(), modernOrders.Load())
	}
}

// Requests keep flowing while the route flips back and forth: none fails, and each one is
// answered by one of the two systems.
func TestFlipsRoutesWithoutFailingRequests(t *testing.T) {
	var legacyOrders, modernOrders atomic.Int64
	f := New(system(t, "legacy", &legacyOrders), system(t, "modern", &modernOrders))
	rule := Rule{Method: "POST", Path: "/orders", Exact: true}
	var failed atomic.Int64
	var wg sync.WaitGroup
	for range 4 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for range 50 {
				if code, _ := send(f, "POST", "/orders"); code != http.StatusOK {
					failed.Add(1)
				}
			}
		}()
	}
	for range 20 {
		f.Move(rule)
		f.Rollback()
	}
	wg.Wait()
	if failed.Load() != 0 || legacyOrders.Load()+modernOrders.Load() != 200 {
		t.Fatalf("failed %d, legacy %d, modern %d", failed.Load(), legacyOrders.Load(), modernOrders.Load())
	}
}
