package microservices

import (
	"context"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync"
	"testing"
	"time"
)

// service answers each path with a fixed status and records the paths it got. A status of 0
// means "hang until the test ends".
type service struct {
	mu    sync.Mutex
	paths []string
	srv   *httptest.Server
}

func newService(t *testing.T, statuses map[string]int) *service {
	s := &service{}
	release := make(chan struct{})
	s.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		s.paths = append(s.paths, r.URL.Path)
		s.mu.Unlock()
		code := statuses[r.URL.Path]
		if code == 0 {
			<-release
			return
		}
		w.WriteHeader(code)
	}))
	t.Cleanup(func() {
		close(release)
		s.srv.Close()
	})
	return s
}

func (s *service) got() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Clone(s.paths)
}

func orders(inv, pay string, timeout time.Duration) Orders {
	client := &http.Client{Timeout: timeout}
	return Orders{
		Inventory: Remote{Name: "inventory", BaseURL: inv, Client: client},
		Payment:   Remote{Name: "payment", BaseURL: pay, Client: client},
	}
}

func TestPlacesWithTwoCalls(t *testing.T) {
	inv := newService(t, map[string]int{"/reserve": 200, "/release": 200})
	pay := newService(t, map[string]int{"/charge": 200})
	res, err := orders(inv.srv.URL, pay.srv.URL, time.Second).Place(context.Background(), 1, 12000)
	if err != nil || !res.Placed {
		t.Fatalf("got %+v, %v", res, err)
	}
	if got := append(inv.got(), pay.got()...); !slices.Equal(got, []string{"/reserve", "/charge"}) {
		t.Fatalf("calls %v", got)
	}
}

func TestReleasesWhenTheCardIsDeclined(t *testing.T) {
	inv := newService(t, map[string]int{"/reserve": 200, "/release": 200})
	pay := newService(t, map[string]int{"/charge": http.StatusPaymentRequired})
	res, _ := orders(inv.srv.URL, pay.srv.URL, time.Second).Place(context.Background(), 5, 12000)
	if res != (Result{Failure: Rejected, Released: true}) {
		t.Fatalf("got %+v", res)
	}
	if got := inv.got(); !slices.Equal(got, []string{"/reserve", "/release"}) {
		t.Fatalf("inventory calls %v", got)
	}
}

func TestReleasesWhenPaymentIsDown(t *testing.T) {
	inv := newService(t, map[string]int{"/reserve": 200, "/release": 200})
	down := httptest.NewServer(http.NotFoundHandler())
	url := down.URL
	down.Close()
	res, _ := orders(inv.srv.URL, url, time.Second).Place(context.Background(), 2, 12000)
	if res != (Result{Failure: Unavailable, Released: true}) {
		t.Fatalf("got %+v", res)
	}
}

func TestTimesOutAndReleasesWhenPaymentHangs(t *testing.T) {
	inv := newService(t, map[string]int{"/reserve": 200, "/release": 200})
	pay := newService(t, map[string]int{}) // /charge hangs
	res, _ := orders(inv.srv.URL, pay.srv.URL, 50*time.Millisecond).Place(context.Background(), 3, 12000)
	if res != (Result{Failure: Timeout, Released: true}) {
		t.Fatalf("got %+v", res)
	}
}

func TestDoesNotChargeWhenTheReservationFails(t *testing.T) {
	inv := newService(t, map[string]int{"/reserve": http.StatusConflict})
	pay := newService(t, map[string]int{"/charge": 200})
	res, _ := orders(inv.srv.URL, pay.srv.URL, time.Second).Place(context.Background(), 4, 12000)
	if res != (Result{Failure: Rejected}) || len(pay.got()) != 0 {
		t.Fatalf("got %+v, payment calls %v", res, pay.got())
	}
}
