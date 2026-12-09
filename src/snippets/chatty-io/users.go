// Package chattyio fetches users from an HTTP service one request per user, several at once,
// or in bounded batches, so the number of round trips can be compared.
package chattyio

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

// User is what GET /users/{id} returns, and one element of what GET /users?ids= returns.
type User struct {
	ID    int    `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
}

// MaxBatch is the most ids the server accepts in one GET /users?ids= request.
const MaxBatch = 100

// Handler serves GET /users/{id} and GET /users?ids=1,2,3 (at most MaxBatch ids, in order).
func Handler(users map[int]User) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /users/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.Atoi(r.PathValue("id"))
		user, ok := users[id]
		if err != nil || !ok {
			http.NotFound(w, r)
			return
		}
		writeJSON(w, user)
	})
	mux.HandleFunc("GET /users", func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Split(r.URL.Query().Get("ids"), ",")
		if len(parts) > MaxBatch {
			http.Error(w, fmt.Sprintf("at most %d ids", MaxBatch), http.StatusBadRequest)
			return
		}
		out := make([]User, 0, len(parts))
		for _, part := range parts {
			id, err := strconv.Atoi(part)
			user, ok := users[id]
			if err != nil || !ok {
				http.Error(w, "unknown id "+part, http.StatusNotFound)
				return
			}
			out = append(out, user)
		}
		writeJSON(w, out)
	})
	return mux
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

// Client calls the service at BaseURL.
type Client struct {
	BaseURL string
	HTTP    *http.Client
}

func (c *Client) get(ctx context.Context, path string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.BaseURL+path, nil)
	if err != nil {
		return err
	}
	res, err := c.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("GET %s: %s", path, res.Status)
	}
	return json.NewDecoder(res.Body).Decode(out)
}

// UsersOneByOne sends one request per id and waits for each response before the next: one round
// trip per user.
func (c *Client) UsersOneByOne(ctx context.Context, ids []int) ([]User, error) {
	out := make([]User, len(ids))
	for i, id := range ids {
		if err := c.get(ctx, "/users/"+strconv.Itoa(id), &out[i]); err != nil {
			return nil, err
		}
	}
	return out, nil
}

// UsersConcurrent sends one request per id with at most limit waiting at once. The waits overlap,
// but the server still receives one request per user.
func (c *Client) UsersConcurrent(ctx context.Context, ids []int, limit int) ([]User, error) {
	out := make([]User, len(ids))
	errs := make([]error, len(ids))
	slots := make(chan struct{}, limit)
	var wg sync.WaitGroup
	for i, id := range ids {
		wg.Add(1)
		slots <- struct{}{}
		go func() {
			defer wg.Done()
			defer func() { <-slots }()
			errs[i] = c.get(ctx, "/users/"+strconv.Itoa(id), &out[i])
		}()
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			return nil, err
		}
	}
	return out, nil
}

// Users packs the ids into requests of at most MaxBatch: one round trip per batch.
func (c *Client) Users(ctx context.Context, ids []int) ([]User, error) {
	out := make([]User, 0, len(ids))
	for start := 0; start < len(ids); start += MaxBatch {
		batch := ids[start:min(start+MaxBatch, len(ids))]
		parts := make([]string, len(batch))
		for i, id := range batch {
			parts[i] = strconv.Itoa(id)
		}
		var got []User
		if err := c.get(ctx, "/users?ids="+strings.Join(parts, ","), &got); err != nil {
			return nil, err
		}
		out = append(out, got...)
	}
	return out, nil
}
