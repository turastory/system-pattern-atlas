package apigateway

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync/atomic"
	"testing"
	"time"
)

// service answers with its name and the X-User-Id it saw, and counts requests.
func service(t *testing.T, name string, delay time.Duration) (*httptest.Server, *atomic.Int64) {
	var n atomic.Int64
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n.Add(1)
		time.Sleep(delay)
		_ = json.NewEncoder(w).Encode(map[string]string{"service": name, "user": r.Header.Get("X-User-Id")})
	}))
	t.Cleanup(srv.Close)
	return srv, &n
}

func mustURL(t *testing.T, raw string) *url.URL {
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func gateway(t *testing.T, perUser *Bucket) (*Gateway, *atomic.Int64, *atomic.Int64) {
	orders, nOrders := service(t, "orders", 0)
	users, nUsers := service(t, "users", 0)
	now := time.Unix(0, 0)
	return &Gateway{
		Routes: []Route{{"/orders/", mustURL(t, orders.URL)}, {"/users/", mustURL(t, users.URL)}},
		Verify: func(token string) (string, bool) {
			if token == "good-42" {
				return "user-42", true
			}
			if token == "good-7" {
				return "user-7", true
			}
			return "", false
		},
		PerUser: perUser,
		Now:     func() time.Time { return now },
	}, nOrders, nUsers
}

func send(h http.Handler, path, token string, header ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest("GET", path, nil)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestRoutesByPathAndPassesTheVerifiedUser(t *testing.T) {
	g, nOrders, nUsers := gateway(t, nil)
	rec := send(g, "/orders/1", "good-42", "X-User-Id", "admin")
	if rec.Code != 200 || rec.Body.String() != `{"service":"orders","user":"user-42"}`+"\n" {
		t.Fatalf("orders: %d %q", rec.Code, rec.Body.String())
	}
	if rec := send(g, "/users/1", "good-42"); rec.Code != 200 || nUsers.Load() != 1 {
		t.Fatalf("users: %d, users got %d", rec.Code, nUsers.Load())
	}
	if rec := send(g, "/payments/1", "good-42"); rec.Code != 404 {
		t.Fatalf("unknown path: %d", rec.Code)
	}
	if nOrders.Load() != 1 {
		t.Fatalf("orders got %d requests", nOrders.Load())
	}
}

func TestStopsRequestsWithoutAValidTokenAtTheGateway(t *testing.T) {
	g, nOrders, _ := gateway(t, nil)
	for _, token := range []string{"", "forged"} {
		if rec := send(g, "/orders/1", token); rec.Code != 401 {
			t.Fatalf("token %q: %d", token, rec.Code)
		}
	}
	if nOrders.Load() != 0 {
		t.Fatalf("orders got %d requests", nOrders.Load())
	}
}

func TestLimitsEachUserWithItsOwnBucket(t *testing.T) {
	g, nOrders, _ := gateway(t, &Bucket{Max: 20, Refill: 10, Interval: time.Second})
	count := func(token string, n int) (ok, limited int) {
		for range n {
			switch send(g, "/orders/1", token).Code {
			case 200:
				ok++
			case 429:
				limited++
			}
		}
		return
	}
	if ok, limited := count("good-42", 100); ok != 20 || limited != 80 {
		t.Fatalf("user-42: %d ok, %d limited", ok, limited)
	}
	if ok, _ := count("good-7", 10); ok != 10 {
		t.Fatalf("user-7: %d ok", ok)
	}
	if nOrders.Load() != 30 {
		t.Fatalf("orders got %d requests", nOrders.Load())
	}
}

func TestAggregatesTwoServicesInOneCall(t *testing.T) {
	orders, _ := service(t, "orders", 0)
	users, _ := service(t, "users", 0)
	h := Aggregate(&http.Client{}, time.Second, map[string]func(string) string{
		"orders": func(id string) string { return orders.URL + "/orders/" + id },
		"users":  func(id string) string { return users.URL + "/users/" + id },
	})
	rec := send(h, "/home/1", "", "X-User-Id", "user-42")
	var got map[string]map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || rec.Code != 200 {
		t.Fatalf("%d %q", rec.Code, rec.Body.String())
	}
	if got["orders"]["service"] != "orders" || got["users"]["user"] != "user-42" {
		t.Fatalf("got %v", got)
	}
}

func TestFailsTheWholeCallWhenOnePartTimesOut(t *testing.T) {
	orders, _ := service(t, "orders", 0)
	blocked := make(chan struct{})
	slow := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-blocked:
		case <-r.Context().Done():
		}
	}))
	t.Cleanup(func() { close(blocked); slow.Close() })
	h := Aggregate(&http.Client{}, 50*time.Millisecond, map[string]func(string) string{
		"orders": func(id string) string { return orders.URL + "/orders/" + id },
		"users":  func(id string) string { return slow.URL + "/users/" + id },
	})
	if rec := send(h, "/home/1", ""); rec.Code != http.StatusBadGateway {
		t.Fatalf("%d", rec.Code)
	}
}
