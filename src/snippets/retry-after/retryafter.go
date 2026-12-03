// Package retryafter retries a 429 or 503 after the wait the server asked for in Retry-After,
// and falls back to exponential back-off when the header is missing, unparsable or longer than
// MaxRetryAfter (the same rule as Envoy's rate_limited_retry_back_off).
//
// Retry-After is delay-seconds or an HTTP-date (RFC 9110 section 10.2.3). http.ParseTime reads
// all three date formats RFC 9110 asks recipients to accept. A date is compared with this
// client's clock.
package retryafter

import (
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Parse returns the wait a Retry-After value asks for, received at now.
func Parse(value string, now time.Time) (time.Duration, bool) {
	value = strings.TrimSpace(value)
	if value == "" {
		return 0, false
	}
	if seconds, err := strconv.ParseUint(value, 10, 32); err == nil {
		return time.Duration(seconds) * time.Second, true
	}
	at, err := http.ParseTime(value)
	if err != nil {
		return 0, false
	}
	return max(0, at.Sub(now)), true
}

type Policy struct {
	MaxAttempts   int           // attempts including the first
	Base          time.Duration // first exponential wait (Envoy base_interval)
	Max           time.Duration // longest exponential wait (Envoy max_interval)
	MaxRetryAfter time.Duration // a longer Retry-After is ignored
}

// Delay is the wait before retry number retry (0 for the first retry).
func (p Policy) Delay(retry int, resp *http.Response, now time.Time) time.Duration {
	if wait, ok := Parse(resp.Header.Get("Retry-After"), now); ok && wait <= p.MaxRetryAfter {
		return wait
	}
	wait := p.Base << retry
	if wait > p.Max || wait <= 0 {
		wait = p.Max
	}
	return wait
}

func retryable(code int) bool {
	return code == http.StatusTooManyRequests || code == http.StatusServiceUnavailable
}

// Do sends the request newReq builds, retrying a 429 or 503 up to MaxAttempts. sleep waits
// (time.Sleep in production; tests pass a recorder). The last response is returned as is.
func Do(client *http.Client, newReq func() (*http.Request, error), p Policy, sleep func(time.Duration)) (*http.Response, error) {
	for attempt := 1; ; attempt++ {
		req, err := newReq()
		if err != nil {
			return nil, err
		}
		resp, err := client.Do(req)
		if err != nil || !retryable(resp.StatusCode) || attempt >= p.MaxAttempts {
			return resp, err
		}
		wait := p.Delay(attempt-1, resp, time.Now())
		resp.Body.Close()
		sleep(wait)
	}
}

// Unavailable answers 503 with Retry-After in whole seconds, rounded up so clients don't come
// back before until.
func Unavailable(w http.ResponseWriter, until, now time.Time) {
	seconds := int64(0)
	if d := until.Sub(now); d > 0 {
		seconds = int64((d + time.Second - 1) / time.Second)
	}
	w.Header().Set("Retry-After", strconv.FormatInt(seconds, 10))
	w.WriteHeader(http.StatusServiceUnavailable)
}
