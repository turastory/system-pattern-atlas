// Package symptombasedalerting measures what users get, so alerts can page on it: the status
// and duration of every request as the client saw it, after load balancers and retries.
//
// Transport wraps an http.RoundTripper and records each response's status code, or "000" when
// no response came back (refused connection, timeout). Measured here, a replica that died while
// the load balancer retried on another one leaves no trace, and a dependency failure that no
// cause-based rule names still shows up as a 5xx.
//
// The recorded symptom-based-alerting run on this page passed a Recorder backed by the
// Prometheus Go client (client_golang v1.25.0):
//
//	requests := prometheus.NewCounterVec(prometheus.CounterOpts{Name: "client_requests_total"},
//		[]string{"code"})
//	duration := prometheus.NewHistogram(prometheus.HistogramOpts{
//		Name: "client_request_duration_seconds", Buckets: buckets})
//
// symptom-rules.yml pages on the two symptoms read from them:
//
//	Errors:  sum(rate(client_requests_total{code=~"5..|000"}[5m])) / sum(rate(client_requests_total[5m]))
//	Latency: histogram_quantile(0.99, sum by (le) (rate(client_request_duration_seconds_bucket[5m])))
package symptombasedalerting

import (
	"net/http"
	"strconv"
	"time"
)

// NoResponse is the code recorded when the request got no HTTP response at all.
const NoResponse = "000"

// Recorder receives one observation per request.
type Recorder interface {
	Record(code string, seconds float64)
}

// IsBad reports whether a recorded code counts against the user: a 5xx or no response.
func IsBad(code string) bool {
	return code == NoResponse || (len(code) == 3 && code[0] == '5')
}

// Transport records every round trip made through Base (http.DefaultTransport when nil).
type Transport struct {
	Base     http.RoundTripper
	Recorder Recorder
	Now      func() time.Time
}

func (t *Transport) RoundTrip(req *http.Request) (*http.Response, error) {
	base := t.Base
	if base == nil {
		base = http.DefaultTransport
	}
	now := t.Now
	if now == nil {
		now = time.Now
	}
	start := now()
	res, err := base.RoundTrip(req)
	code := NoResponse
	if err == nil {
		code = strconv.Itoa(res.StatusCode)
	}
	t.Recorder.Record(code, now().Sub(start).Seconds())
	return res, err
}
