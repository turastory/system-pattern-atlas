package chain

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

var orders = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { fmt.Fprint(w, "orders") })

func send(h http.Handler, path, token string) int {
	r := httptest.NewRequest(http.MethodGet, path, nil)
	r.RemoteAddr = "198.51.100.7:40000"
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w.Code
}

func TestFirstAnswerStopsTheChain(t *testing.T) {
	h := New("good", 10, orders)
	for _, c := range []struct {
		path, token string
		want        int
	}{
		{"/orders", "good", 200},
		{"/orders", "", 401},
		{"/elsewhere", "good", 404},
	} {
		if got := send(h, c.path, c.token); got != c.want {
			t.Errorf("%s %q: got %d, want %d", c.path, c.token, got, c.want)
		}
	}
}

func TestOrderDecidesWhatTheBudgetCounts(t *testing.T) {
	// 10 requests without a token, then 1 with it, from one IP; budget 5.
	run := func(handlers ...Handler) int {
		h := Chain(append(handlers, Route("/orders", orders), NotFound())...)
		for i := 0; i < 10; i++ {
			send(h, "/orders", "")
		}
		return send(h, "/orders", "good")
	}
	if got := run(Auth("good"), RateLimit(5)); got != 200 {
		t.Errorf("auth first: got %d, want 200", got)
	}
	if got := run(RateLimit(5), Auth("good")); got != 429 {
		t.Errorf("limit first: got %d, want 429", got)
	}
}

func TestFallingOffTheEnd(t *testing.T) {
	bare := Chain(Auth("good"), Route("/orders", orders))
	r := httptest.NewRequest(http.MethodGet, "/elsewhere", nil)
	r.Header.Set("Authorization", "Bearer good")
	w := httptest.NewRecorder()
	bare.ServeHTTP(w, r)
	if w.Code != 200 || w.Body.Len() != 0 {
		t.Errorf("without NotFound: got %d with %d bytes, want an empty 200", w.Code, w.Body.Len())
	}
}
