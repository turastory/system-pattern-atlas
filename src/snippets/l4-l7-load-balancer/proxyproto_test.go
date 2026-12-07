package l4l7

import (
	"bufio"
	"io"
	"net"
	"strings"
	"testing"
)

func TestParseV1ReadsTheClientAddress(t *testing.T) {
	r := bufio.NewReader(strings.NewReader("PROXY TCP4 192.168.0.1 192.168.0.11 56324 443\r\nGET / HTTP/1.1\r\n"))
	src, err := ParseV1(r)
	if err != nil {
		t.Fatal(err)
	}
	if src.String() != "192.168.0.1:56324" {
		t.Fatalf("source %s", src)
	}
	rest, _ := r.ReadString('\n')
	if rest != "GET / HTTP/1.1\r\n" {
		t.Fatalf("payload after the header was lost: %q", rest)
	}
}

func TestParseV1AcceptsUnknown(t *testing.T) {
	src, err := ParseV1(bufio.NewReader(strings.NewReader("PROXY UNKNOWN\r\n")))
	if err != nil || src != nil {
		t.Fatalf("got %v, %v", src, err)
	}
}

func TestParseV1RejectsMissingOrOverlongHeaders(t *testing.T) {
	for _, input := range []string{
		"GET / HTTP/1.1\r\n",
		"PROXY TCP4 192.168.0.1 192.168.0.11 56324\r\n",
		"PROXY TCP4 not-an-ip 192.168.0.11 56324 443\r\n",
		"PROXY TCP4 192.168.0.1 192.168.0.11 56324 443\n",
		"PROXY TCP4 " + strings.Repeat("1", 120) + "\r\n",
	} {
		if _, err := ParseV1(bufio.NewReader(strings.NewReader(input))); err != ErrNoHeader {
			t.Fatalf("%q: got %v", input, err)
		}
	}
}

func TestListenerSkipsConnectionsWithoutHeader(t *testing.T) {
	inner, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	l := &Listener{Listener: inner}
	defer l.Close()
	send := func(text string) {
		c, err := net.Dial("tcp", inner.Addr().String())
		if err != nil {
			t.Error(err)
			return
		}
		_, _ = io.WriteString(c, text)
		if !strings.HasPrefix(text, "PROXY") {
			c.Close()
		}
	}
	go func() {
		send("hello\r\n")
		send("PROXY TCP4 10.1.2.3 10.0.0.1 40000 8081\r\nping")
	}()
	conn, err := l.Accept()
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if conn.RemoteAddr().String() != "10.1.2.3:40000" {
		t.Fatalf("remote %s", conn.RemoteAddr())
	}
	buf := make([]byte, 4)
	if _, err := io.ReadFull(conn, buf); err != nil || string(buf) != "ping" {
		t.Fatalf("read %q, %v", buf, err)
	}
}
