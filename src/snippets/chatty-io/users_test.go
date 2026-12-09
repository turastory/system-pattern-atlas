package chattyio

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func testUsers(n int) map[int]User {
	users := make(map[int]User, n)
	for id := 1; id <= n; id++ {
		users[id] = User{ID: id, Name: fmt.Sprintf("user %d", id), Email: fmt.Sprintf("u%d@example.com", id)}
	}
	return users
}

func ids(n int) []int {
	out := make([]int, n)
	for i := range out {
		out[i] = i + 1
	}
	return out
}

// server counts the requests it receives and waits delay before each answer, standing in for a
// network round trip.
func server(t testing.TB, users map[int]User, delay time.Duration) (*Client, *atomic.Int64) {
	var requests atomic.Int64
	inner := Handler(users)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		if delay > 0 {
			time.Sleep(delay)
		}
		inner.ServeHTTP(w, r)
	}))
	t.Cleanup(srv.Close)
	transport := &http.Transport{MaxIdleConnsPerHost: 16}
	t.Cleanup(transport.CloseIdleConnections)
	return &Client{BaseURL: srv.URL, HTTP: &http.Client{Transport: transport}}, &requests
}

func TestRequestCounts(t *testing.T) {
	users := testUsers(250)
	want := make([]User, 250)
	for i := range want {
		want[i] = users[i+1]
	}
	ctx := context.Background()
	for _, tc := range []struct {
		name     string
		fetch    func(*Client) ([]User, error)
		requests int64
	}{
		{"one by one", func(c *Client) ([]User, error) { return c.UsersOneByOne(ctx, ids(250)) }, 250},
		{"concurrent", func(c *Client) ([]User, error) { return c.UsersConcurrent(ctx, ids(250), 10) }, 250},
		{"batched", func(c *Client) ([]User, error) { return c.Users(ctx, ids(250)) }, 3},
	} {
		t.Run(tc.name, func(t *testing.T) {
			client, requests := server(t, users, 0)
			got, err := tc.fetch(client)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, want) {
				t.Fatalf("users differ")
			}
			if n := requests.Load(); n != tc.requests {
				t.Fatalf("requests = %d, want %d", n, tc.requests)
			}
		})
	}
}

func TestServerRejectsOversizedBatch(t *testing.T) {
	client, _ := server(t, testUsers(MaxBatch+1), 0)
	parts := make([]string, MaxBatch+1)
	for i := range parts {
		parts[i] = fmt.Sprint(i + 1)
	}
	var got []User
	err := client.get(context.Background(), "/users?ids="+strings.Join(parts, ","), &got)
	if err == nil || !strings.Contains(err.Error(), "400") {
		t.Fatalf("err = %v, want 400", err)
	}
}

// BenchmarkUsers fetches 100 users from a loopback server, with no added delay and with 1 ms
// before each answer. CHATTY_BENCH=1 adds the 1 ms runs, which are slow.
func BenchmarkUsers(b *testing.B) {
	delays := []time.Duration{0}
	if os.Getenv("CHATTY_BENCH") != "" {
		delays = append(delays, time.Millisecond)
	}
	ctx := context.Background()
	for _, delay := range delays {
		for _, s := range []struct {
			name  string
			fetch func(*Client) ([]User, error)
		}{
			{"one-by-one", func(c *Client) ([]User, error) { return c.UsersOneByOne(ctx, ids(100)) }},
			{"concurrent-10", func(c *Client) ([]User, error) { return c.UsersConcurrent(ctx, ids(100), 10) }},
			{"batched", func(c *Client) ([]User, error) { return c.Users(ctx, ids(100)) }},
		} {
			b.Run(fmt.Sprintf("delay=%s/%s", delay, s.name), func(b *testing.B) {
				client, requests := server(b, testUsers(100), delay)
				if _, err := s.fetch(client); err != nil { // warm the connections
					b.Fatal(err)
				}
				requests.Store(0)
				b.ResetTimer()
				for range b.N {
					if _, err := s.fetch(client); err != nil {
						b.Fatal(err)
					}
				}
				b.ReportMetric(float64(requests.Load())/float64(b.N), "requests/op")
			})
		}
	}
}
