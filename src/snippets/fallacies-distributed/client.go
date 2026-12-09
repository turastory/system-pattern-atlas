// Package fallacies calls a payment server over a seeded fake network, once with a client written
// as if the network were reliable and latency were zero, and once with a client that has a
// timeout, retries with exponential backoff and an idempotency key. Calls run one after another
// on a virtual clock in milliseconds, so a seed gives the same run every time. Same model as
// fallacies.ts in this folder.
//
// The fallacies: Arnon Rotem-Gal-Oz, "Fallacies of Distributed Computing Explained":
// https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf
package fallacies

import (
	"math"
	"sort"
	"strconv"
)

// Rng is mulberry32, a small seeded generator (the same as the site's TypeScript model).
type Rng struct{ state uint32 }

// NewRng seeds a generator.
func NewRng(seed uint32) *Rng { return &Rng{state: seed} }

// Next returns a number in [0, 1).
func (r *Rng) Next() float64 {
	r.state += 0x6d2b79f5
	t := r.state
	t = (t ^ (t >> 15)) * (t | 1)
	t ^= t + (t^(t>>7))*(t|61)
	return float64(t^(t>>14)) / 4294967296
}

// Network drops and delays messages. Every message draws two numbers: loss, then jitter.
type Network struct {
	LossRate   float64 // share of messages dropped, in each direction
	OneWayMs   float64 // base one-way latency
	JitterMs   float64 // extra latency, uniform in [0, JitterMs)
	BytesPerMs float64 // bandwidth; 0 means unlimited
	Rng        *Rng
}

// Send reports whether a message of `bytes` arrives and how long it takes.
func (n *Network) Send(bytes int) (bool, float64) {
	lost := n.Rng.Next() < n.LossRate
	ms := n.OneWayMs + float64(n.Rng.Next()*n.JitterMs) // float64() keeps arm64 from fusing this into one FMA
	if n.BytesPerMs > 0 {
		ms += float64(bytes) / n.BytesPerMs
	}
	return !lost, ms
}

// Server charges a card once per request, or once per idempotency key when the request has one.
type Server struct {
	Charges int
	seen    map[string]bool
}

// Charge handles one request that reached the server.
func (s *Server) Charge(key string) {
	if key != "" {
		if s.seen == nil {
			s.seen = map[string]bool{}
		}
		if s.seen[key] {
			return // the stored result is returned, nothing is charged again
		}
		s.seen[key] = true
	}
	s.Charges++
}

// Policy is how the client waits and retries. The zero value waits forever and never retries.
type Policy struct {
	AttemptTimeoutMs  float64 // 0: wait forever for a reply
	MaxAttempts       int     // including the first attempt
	InitialBackoffMs  float64
	MaxBackoffMs      float64
	BackoffMultiplier float64
	DeadlineMs        float64 // across all attempts; 0: none
	UseIdempotencyKey bool
}

// Outcome of one call as the client sees it.
type Outcome int

const (
	OK     Outcome = iota
	Hung           // no reply and no timeout: the caller waits forever
	Failed         // attempts or deadline used up
)

// Message sizes of a charge call.
const (
	RequestBytes  = 200
	ResponseBytes = 200
)

// CallResult is one call: what the client saw, and how many charges it caused.
type CallResult struct {
	Outcome  Outcome
	Attempts int
	Ms       float64
	Charged  int
}

// Call makes charge call `id` and returns what happened.
func Call(net *Network, srv *Server, p Policy, id int) CallResult {
	key := ""
	if p.UseIdempotencyKey {
		key = "charge-" + strconv.Itoa(id)
	}
	before := srv.Charges
	elapsed := 0.0
	backoff := p.InitialBackoffMs
	for attempt := 1; ; attempt++ {
		reqOK, reqMs := net.Send(RequestBytes)
		respOK, respMs := false, 0.0
		if reqOK {
			srv.Charge(key)
			respOK, respMs = net.Send(ResponseBytes)
		}
		rtt := reqMs + respMs
		if reqOK && respOK && (p.AttemptTimeoutMs == 0 || rtt <= p.AttemptTimeoutMs) {
			return CallResult{OK, attempt, elapsed + rtt, srv.Charges - before}
		}
		if p.AttemptTimeoutMs == 0 {
			return CallResult{Hung, attempt, elapsed, srv.Charges - before}
		}
		elapsed += p.AttemptTimeoutMs
		if attempt >= p.MaxAttempts || (p.DeadlineMs > 0 && elapsed+backoff >= p.DeadlineMs) {
			return CallResult{Failed, attempt, elapsed, srv.Charges - before}
		}
		elapsed += backoff
		backoff = min(backoff*p.BackoffMultiplier, p.MaxBackoffMs)
	}
}

// Report sums up a run of calls.
type Report struct {
	Calls, OK, Hung, Failed int
	Attempts                int
	Charges                 int
	Duplicates              int // charges beyond the first for the same call
	ChargedNotOK            int // calls that charged the card but did not return OK
	P50Ms, P99Ms, MaxMs     float64
}

// Run makes `calls` charge calls one after another.
func Run(net *Network, p Policy, calls int) Report {
	srv := &Server{}
	r := Report{Calls: calls}
	var okMs []float64
	for id := range calls {
		c := Call(net, srv, p, id)
		r.Attempts += c.Attempts
		switch c.Outcome {
		case OK:
			r.OK++
			okMs = append(okMs, c.Ms)
		case Hung:
			r.Hung++
		case Failed:
			r.Failed++
		}
		if c.Charged > 1 {
			r.Duplicates += c.Charged - 1
		}
		if c.Charged > 0 && c.Outcome != OK {
			r.ChargedNotOK++
		}
	}
	r.Charges = srv.Charges
	r.P50Ms = Percentile(okMs, 0.50)
	r.P99Ms = Percentile(okMs, 0.99)
	r.MaxMs = Percentile(okMs, 1)
	return r
}

// Percentile is the nearest-rank percentile of `values` (0 for none).
func Percentile(values []float64, p float64) float64 {
	if len(values) == 0 {
		return 0
	}
	sorted := append([]float64(nil), values...)
	sort.Float64s(sorted)
	rank := int(math.Ceil(p*float64(len(sorted)))) - 1
	return sorted[max(0, min(rank, len(sorted)-1))]
}

// FetchMs is how long it takes to fetch items in `calls` calls of `perCall` items each, over a
// network that loses nothing: every call pays one round trip plus its bytes over the bandwidth.
func FetchMs(net *Network, calls, perCall, itemBytes int) float64 {
	total := 0.0
	for range calls {
		_, req := net.Send(RequestBytes)
		_, resp := net.Send(perCall * itemBytes)
		total += req + resp
	}
	return total
}
