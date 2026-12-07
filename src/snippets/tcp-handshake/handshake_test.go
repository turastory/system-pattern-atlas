package tcphandshake

import (
	"context"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"slices"
	"testing"
	"time"
)

func TestConnectTime(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	conn, took, err := ConnectTime(context.Background(), ln.Addr().String(), time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	// The kernel completes the handshake before accept() is called.
	if took <= 0 || took > time.Second {
		t.Fatalf("connect took %v", took)
	}
}

func TestSynSchedule(t *testing.T) {
	sends, giveUp := SynSchedule(6, 4)
	want := []time.Duration{0, 1, 2, 3, 4, 5, 7, 11, 19, 35, 67}
	for i := range want {
		want[i] *= time.Second
	}
	if !slices.Equal(sends, want) || giveUp != 131*time.Second {
		t.Fatalf("sends %v, give up %v", sends, giveUp)
	}
	if _, classic := SynSchedule(6, 0); classic != 127*time.Second {
		t.Fatalf("without linear timeouts gives up at %v", classic)
	}
}

// reusedOnSecondRequest makes two requests in a row and reports whether the second one
// went over a connection kept from the first.
func reusedOnSecondRequest(t *testing.T, transport http.RoundTripper, url string) bool {
	t.Helper()
	client := &http.Client{Transport: transport}
	reused := false
	for range 2 {
		trace := &httptrace.ClientTrace{GotConn: func(info httptrace.GotConnInfo) { reused = info.Reused }}
		req, _ := http.NewRequestWithContext(httptrace.WithClientTrace(context.Background(), trace), "GET", url, nil)
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		// Read the body to the end so the connection goes back to the idle pool.
		_, _ = io.Copy(io.Discard, resp.Body)
		_ = resp.Body.Close()
	}
	return reused
}

func TestTransportReusesConnections(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))
	defer server.Close()

	if !reusedOnSecondRequest(t, NewTransport(16, time.Second), server.URL) {
		t.Fatal("second request dialed again")
	}
	closing := NewTransport(16, time.Second)
	closing.DisableKeepAlives = true
	if reusedOnSecondRequest(t, closing, server.URL) {
		t.Fatal("reused a connection with keep-alives off")
	}
}
