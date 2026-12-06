package latency

import (
	"errors"
	"math"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func near(t *testing.T, name string, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-9 {
		t.Errorf("%s = %v, want %v", name, got, want)
	}
}

func fill(h *Histogram, n int, seconds float64) {
	for i := 0; i < n; i++ {
		h.Observe(seconds)
	}
}

// Same per-minute counts as prometheus-rules.test.yml: instance a has 16 slow requests of 400.
func instances() []*Histogram {
	bounds := []float64{0.005, 0.5, 1}
	a := NewHistogram(bounds)
	fill(a, 384, 0.002)
	fill(a, 16, 0.75)
	out := []*Histogram{a}
	for _, n := range []int{300, 200, 100} {
		h := NewHistogram(bounds)
		fill(h, n, 0.002)
		out = append(out, h)
	}
	return out
}

func TestMergedQuantileIsNotTheAverageOfQuantiles(t *testing.T) {
	parts := instances()
	sum := 0.0
	for _, h := range parts {
		sum += h.Quantile(0.99)
	}
	near(t, "a p99", parts[0].Quantile(0.99), 0.875)
	near(t, "average of p99", sum/4, 0.2224625)
	merged, err := Merge(parts...)
	if err != nil {
		t.Fatal(err)
	}
	if merged.Count() != 1000 {
		t.Fatalf("count = %d", merged.Count())
	}
	near(t, "merged p99", merged.Quantile(0.99), 0.6875)
}

func TestMergeRefusesDifferentBounds(t *testing.T) {
	_, err := Merge(NewHistogram([]float64{1}), NewHistogram(DefaultBounds))
	if !errors.Is(err, ErrBounds) {
		t.Fatalf("err = %v", err)
	}
}

func TestQuantileInInfBucketReturnsHighestBound(t *testing.T) {
	h := NewHistogram([]float64{0.1, 10})
	fill(h, 2, 30)
	near(t, "p99", h.Quantile(0.99), 10)
	if !math.IsNaN(NewHistogram(DefaultBounds).Quantile(0.5)) {
		t.Fatal("empty histogram should be NaN")
	}
}

func TestPercentileNearestRank(t *testing.T) {
	samples := make([]float64, 100)
	for i := range samples {
		samples[i] = float64(i + 1)
	}
	near(t, "p50", Percentile(samples, 0.5), 50)
	near(t, "p99", Percentile(samples, 0.99), 99)
	near(t, "p99.9 of 100", Percentile(samples, 0.999), 100)
}

func TestMiddlewareObservesEveryRequest(t *testing.T) {
	h := NewHistogram(DefaultBounds)
	handler := Middleware(h, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(2 * time.Millisecond)
	}))
	for i := 0; i < 3; i++ {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/", nil))
	}
	if h.Count() != 3 {
		t.Fatalf("count = %d", h.Count())
	}
	if q := h.Quantile(0.5); q <= 0 || q > 0.1 {
		t.Fatalf("p50 = %v, want a few milliseconds", q)
	}
}
