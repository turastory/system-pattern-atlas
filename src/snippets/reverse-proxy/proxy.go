// Package reverseproxy is a small reverse proxy in Go and the backend side of the forwarding
// headers it sets.
//
// NewRouter sends each request to the first route whose host and path prefix match, through
// httputil.ReverseProxy with a Rewrite function. Before Rewrite runs, ReverseProxy removes the
// hop-by-hop headers and the inbound Forwarded and X-Forwarded-* headers, so a client cannot
// plant its own X-Forwarded-For; SetXForwarded then sets X-Forwarded-For to the address the
// proxy saw, with X-Forwarded-Host and X-Forwarded-Proto.
//
// ClientIP is for the backend: behind a chain of proxies it trusts, the client is the address
// the outermost trusted proxy saw. That is the trustedProxies-th entry from the right of
// X-Forwarded-For (the nearest proxy is the TCP peer itself). Entries further left came from
// the client and can be anything.
package reverseproxy

import (
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
)

// Route sends requests for Host (any host when empty) whose path starts with PathPrefix to
// Target.
type Route struct {
	Host       string
	PathPrefix string
	Target     *url.URL
}

func (r Route) matches(req *http.Request) bool {
	host := req.Host
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	return (r.Host == "" || strings.EqualFold(r.Host, host)) && strings.HasPrefix(req.URL.Path, r.PathPrefix)
}

// NewRouter proxies each request to the first matching route and answers 404 when none
// matches. The backend gets the original Host header.
func NewRouter(routes []Route) http.Handler {
	proxies := make([]*httputil.ReverseProxy, len(routes))
	for i, route := range routes {
		proxies[i] = &httputil.ReverseProxy{Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(route.Target)
			r.SetXForwarded()
			r.Out.Host = r.In.Host
		}}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		for i, route := range routes {
			if route.matches(req) {
				proxies[i].ServeHTTP(w, req)
				return
			}
		}
		http.NotFound(w, req)
	})
}

// ClientIP is the client address of a request that came through trustedProxies proxies the
// backend trusts (0 when clients connect directly). With too few X-Forwarded-For entries it
// returns the leftmost address it has.
func ClientIP(req *http.Request, trustedProxies int) string {
	chain := []string{}
	for _, field := range req.Header.Values("X-Forwarded-For") {
		for _, part := range strings.Split(field, ",") {
			if part = strings.TrimSpace(part); part != "" {
				chain = append(chain, part)
			}
		}
	}
	peer := req.RemoteAddr
	if host, _, err := net.SplitHostPort(peer); err == nil {
		peer = host
	}
	chain = append(chain, peer)
	return chain[max(0, len(chain)-1-trustedProxies)]
}
