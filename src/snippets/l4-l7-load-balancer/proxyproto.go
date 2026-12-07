// Package l4l7 reads the PROXY protocol v1 header that an L4 load balancer (Envoy tcp_proxy
// with upstream_proxy_protocol, nginx stream with proxy_protocol on, HAProxy send-proxy) writes
// at the start of each connection, so the backend sees the client's address instead of the
// load balancer's.
//
// The receiver must expect the header on every connection of this listener and must not guess
// whether it is there: a client that can reach the listener directly could otherwise send its
// own header and claim any address. Put this listener only behind the load balancer.
// Spec: https://www.haproxy.org/download/3.0/doc/proxy-protocol.txt
package l4l7

import (
	"bufio"
	"errors"
	"net"
	"strconv"
	"strings"
	"time"
)

// maxV1Header is the longest v1 line, CRLF included (107 bytes in the spec).
const maxV1Header = 107

// ErrNoHeader means the connection did not start with a valid PROXY v1 line.
var ErrNoHeader = errors.New("proxyproto: missing or invalid PROXY v1 header")

// ParseV1 reads one PROXY v1 line from r and returns the source address it names. For
// "PROXY UNKNOWN" it returns nil and no error: the sender did not know the client.
func ParseV1(r *bufio.Reader) (*net.TCPAddr, error) {
	line := make([]byte, 0, maxV1Header)
	for len(line) < maxV1Header {
		b, err := r.ReadByte()
		if err != nil {
			return nil, ErrNoHeader
		}
		line = append(line, b)
		if b == '\n' {
			break
		}
	}
	text, ok := strings.CutSuffix(string(line), "\r\n")
	if !ok {
		return nil, ErrNoHeader
	}
	fields := strings.Split(text, " ")
	if len(fields) >= 2 && fields[0] == "PROXY" && fields[1] == "UNKNOWN" {
		return nil, nil
	}
	if len(fields) != 6 || fields[0] != "PROXY" || (fields[1] != "TCP4" && fields[1] != "TCP6") {
		return nil, ErrNoHeader
	}
	ip := net.ParseIP(fields[2])
	port, err := strconv.ParseUint(fields[4], 10, 16)
	if ip == nil || err != nil {
		return nil, ErrNoHeader
	}
	return &net.TCPAddr{IP: ip, Port: int(port)}, nil
}

// Listener wraps a listener whose every connection starts with a PROXY v1 header.
type Listener struct {
	net.Listener
	// HeaderTimeout bounds the wait for the header; 0 means 5 seconds.
	HeaderTimeout time.Duration
}

// Accept reads the header and returns a connection whose RemoteAddr is the client's address.
// A connection without a valid header is closed and skipped, and Accept waits for the next
// one; http.Server stops serving on an Accept error that is not temporary.
func (l *Listener) Accept() (net.Conn, error) {
	for {
		conn, err := l.Listener.Accept()
		if err != nil {
			return nil, err
		}
		if proxied, err := l.readHeader(conn); err == nil {
			return proxied, nil
		}
		conn.Close()
	}
}

func (l *Listener) readHeader(conn net.Conn) (net.Conn, error) {
	timeout := l.HeaderTimeout
	if timeout == 0 {
		timeout = 5 * time.Second
	}
	_ = conn.SetReadDeadline(time.Now().Add(timeout))
	reader := bufio.NewReaderSize(conn, 256)
	src, err := ParseV1(reader)
	_ = conn.SetReadDeadline(time.Time{})
	if err != nil {
		return nil, err
	}
	return &proxiedConn{Conn: conn, reader: reader, remote: src}, nil
}

type proxiedConn struct {
	net.Conn
	reader *bufio.Reader
	remote *net.TCPAddr
}

// Read returns the bytes after the header, including any already buffered.
func (c *proxiedConn) Read(p []byte) (int, error) { return c.reader.Read(p) }

// RemoteAddr is the client the load balancer named, or the balancer itself for PROXY UNKNOWN.
func (c *proxiedConn) RemoteAddr() net.Addr {
	if c.remote == nil {
		return c.Conn.RemoteAddr()
	}
	return c.remote
}
