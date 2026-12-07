package horizontalpodautoscaler

import (
	"errors"
	"testing"
)

func ready(name string, request, usage int64) Pod {
	return Pod{Name: name, RequestMilli: request, UsageMilli: usage, HasMetric: true, Ready: true}
}

func TestDesiredReplicasFollowsTheRatio(t *testing.T) {
	cases := []struct {
		name    string
		current int32
		pods    []Pod
		want    int32
		util    int32
	}{
		// One Pod using 500m of a 200m request is at 250%; a 50% target asks for ceil(1 * 5) = 5.
		{"saturated pod", 1, []Pod{ready("a", 200, 500)}, 5, 250},
		// Usage at twice the target doubles the replicas.
		{"double", 2, []Pod{ready("a", 200, 200), ready("b", 200, 200)}, 4, 100},
		// 54% against 50% is a ratio of 1.08, inside the 0.1 tolerance: no change.
		{"within tolerance", 3, []Pod{ready("a", 200, 108), ready("b", 200, 108), ready("c", 200, 108)}, 3, 54},
		// 56% is a ratio of 1.12: ceil(3 * 1.12) = 4.
		{"just outside", 3, []Pod{ready("a", 200, 112), ready("b", 200, 112), ready("c", 200, 112)}, 4, 56},
		// Load gone: 5% of the request across 5 Pods asks for ceil(5 * 0.1) = 1.
		{"scale down", 5, []Pod{ready("a", 200, 10), ready("b", 200, 10), ready("c", 200, 10), ready("d", 200, 10), ready("e", 200, 10)}, 1, 5},
		// Utilization is truncated to a whole percent before the ratio: 109.9% reads as 109%.
		{"truncated", 1, []Pod{ready("a", 1000, 1099)}, 3, 109},
	}
	for _, c := range cases {
		got, util, err := DesiredReplicas(c.current, 50, c.pods, DefaultTolerance)
		if err != nil || got != c.want || util != c.util {
			t.Errorf("%s: got %d (%d%%) %v, want %d (%d%%)", c.name, got, util, err, c.want, c.util)
		}
	}
}

func TestPodsSetAsideDampTheChange(t *testing.T) {
	// Scale-up with two new Pods not Ready yet: they count as 0%, so 250% on the first Pod
	// becomes (500 + 0 + 0) / 600 = 83%, ratio 1.66, ceil(3 * 1.66) = 5 instead of 15.
	starting := []Pod{
		ready("a", 200, 500),
		{Name: "b", RequestMilli: 200, UsageMilli: 300, HasMetric: true, Ready: false},
		{Name: "c", RequestMilli: 200, HasMetric: false},
	}
	got, util, err := DesiredReplicas(3, 50, starting, DefaultTolerance)
	if err != nil || got != 5 || util != 250 {
		t.Errorf("scale-up with unready and missing: %d (%d%%) %v, want 5 (250%%)", got, util, err)
	}

	// Scale-down with a Pod missing its metric: it counts as using its full request, which
	// turns a 10% reading into (20 + 200) / 400 = 55%, back inside the tolerance: no change.
	got, _, _ = DesiredReplicas(2, 50, []Pod{ready("a", 200, 20), {Name: "b", RequestMilli: 200}}, DefaultTolerance)
	if got != 2 {
		t.Errorf("scale-down with a missing metric: %d, want 2", got)
	}

	// A Pod that is not Ready does not hold back a scale-down; it is left out of the average.
	got, _, _ = DesiredReplicas(2, 50, []Pod{ready("a", 200, 20), {Name: "b", RequestMilli: 200, UsageMilli: 400, HasMetric: true}}, DefaultTolerance)
	if got != 1 {
		t.Errorf("scale-down with an unready pod: %d, want 1", got)
	}
}

func TestNoRequestNoUtilization(t *testing.T) {
	_, _, err := DesiredReplicas(1, 50, []Pod{{Name: "a", UsageMilli: 500, HasMetric: true, Ready: true}}, DefaultTolerance)
	if !errors.Is(err, ErrMissingRequest) {
		t.Errorf("got %v, want ErrMissingRequest", err)
	}
	if _, _, err := DesiredReplicas(1, 50, []Pod{{Name: "a", RequestMilli: 200}}, DefaultTolerance); err == nil {
		t.Error("no metrics at all should be an error")
	}
	if _, _, err := DesiredReplicas(1, 50, nil, DefaultTolerance); err == nil {
		t.Error("no pods should be an error")
	}
}
