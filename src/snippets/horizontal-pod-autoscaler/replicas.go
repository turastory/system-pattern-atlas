// Package horizontalpodautoscaler computes the replica count a HorizontalPodAutoscaler asks for
// from a CPU utilization target, the way the controller's replica calculator does in Kubernetes
// v1.34.2 (pkg/controller/podautoscaler/replica_calculator.go and metrics/utilization.go):
// utilization is usage over requests, Pods that are not Ready or have no metric yet are set aside,
// and then counted pessimistically so they damp the change instead of driving it.
package horizontalpodautoscaler

import (
	"errors"
	"fmt"
	"math"
)

// Pod is one Pod of the scale target as the controller sees it.
type Pod struct {
	Name string
	// RequestMilli is the sum of the containers' CPU requests. 0 means a container has none.
	RequestMilli int64
	// UsageMilli is the latest CPU usage from the metrics API (metrics-server).
	UsageMilli int64
	// HasMetric is false when the metrics API has no sample for the Pod yet.
	HasMetric bool
	// Ready is false while the Pod is starting (or its sample predates Ready).
	Ready bool
}

// Tolerance is how far the usage ratio may stray from 1.0 before anything changes;
// the cluster-wide default is 0.1 both ways.
type Tolerance struct{ Down, Up float64 }

// DefaultTolerance is --horizontal-pod-autoscaler-tolerance's default.
var DefaultTolerance = Tolerance{Down: 0.1, Up: 0.1}

func (t Tolerance) within(ratio float64) bool { return 1-t.Down <= ratio && ratio <= 1+t.Up }

// ErrMissingRequest is returned when a Pod has no CPU request: utilization is not defined, and
// the HPA takes no action for the metric.
var ErrMissingRequest = errors.New("missing request for cpu")

// utilization is sum(usage) * 100 / sum(requests), truncated to a whole percent, and the ratio
// to the target that the controller scales by.
func utilization(pods map[string]Pod, usage map[string]int64, target int32) (float64, int32) {
	var used, requested int64
	for name, pod := range pods {
		used += usage[name]
		requested += pod.RequestMilli
	}
	u := int32(used * 100 / requested)
	return float64(u) / float64(target), u
}

// DesiredReplicas returns the replicas the metric asks for, before minReplicas, maxReplicas and
// the scaling behavior (rate limits and the scale-down stabilization window) apply, plus the
// utilization the HPA reports in its status (from the Ready Pods with metrics only).
func DesiredReplicas(current, targetPercent int32, pods []Pod, tol Tolerance) (int32, int32, error) {
	if len(pods) == 0 {
		return 0, 0, errors.New("no pods")
	}
	counted := map[string]Pod{}
	usage := map[string]int64{}
	var unready, missing []Pod
	for _, pod := range pods {
		if pod.RequestMilli <= 0 {
			return 0, 0, fmt.Errorf("pod %s: %w", pod.Name, ErrMissingRequest)
		}
		switch {
		case !pod.HasMetric:
			missing = append(missing, pod)
		case !pod.Ready:
			unready = append(unready, pod)
		default:
			counted[pod.Name] = pod
			usage[pod.Name] = pod.UsageMilli
		}
	}
	if len(counted) == 0 {
		return 0, 0, errors.New("no metrics for Ready pods")
	}
	ratio, reported := utilization(counted, usage, targetPercent)

	scaleUpWithUnready := len(unready) > 0 && ratio > 1
	if !scaleUpWithUnready && len(missing) == 0 {
		if tol.within(ratio) {
			return current, reported, nil
		}
		return int32(math.Ceil(ratio * float64(len(counted)))), reported, nil
	}

	// Fill in the Pods set aside so they hold the change back: a missing metric counts as the
	// full request (or the target, if above 100%) on a scale-down and as 0 on a scale-up; a Pod
	// that is not Ready counts as 0 on a scale-up.
	for _, pod := range missing {
		switch {
		case ratio < 1:
			counted[pod.Name] = pod
			usage[pod.Name] = pod.RequestMilli * int64(max(100, targetPercent)) / 100
		case ratio > 1:
			counted[pod.Name] = pod
			usage[pod.Name] = 0
		}
	}
	if scaleUpWithUnready {
		for _, pod := range unready {
			counted[pod.Name] = pod
			usage[pod.Name] = 0
		}
	}
	newRatio, _ := utilization(counted, usage, targetPercent)
	if tol.within(newRatio) || (ratio < 1 && newRatio > 1) || (ratio > 1 && newRatio < 1) {
		return current, reported, nil
	}
	next := int32(math.Ceil(newRatio * float64(len(counted))))
	if (newRatio < 1 && next > current) || (newRatio > 1 && next < current) {
		return current, reported, nil
	}
	return next, reported, nil
}
