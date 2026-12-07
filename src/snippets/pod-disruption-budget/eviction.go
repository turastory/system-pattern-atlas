// Package poddisruptionbudget evicts Pods through the Kubernetes Eviction API the way kubectl
// drain does, and computes the budget a PodDisruptionBudget leaves.
//
// An eviction is a policy-checked delete: the API server answers 201 (or 200) and deletes the
// Pod gracefully when the Pod's PodDisruptionBudget allows one more disruption, and 429 Too Many
// Requests when it does not. A caller retries a 429 later; kubectl drain waits 5 s between tries
// until every Pod is gone or its --timeout ends. A plain DELETE of the Pod skips the budget.
//
// The budget follows pkg/controller/disruption in Kubernetes: a percentage is taken of the
// workload's desired replicas and rounded up, desiredHealthy is minAvailable or replicas minus
// maxUnavailable, and disruptionsAllowed is the Ready Pods not being deleted minus desiredHealthy,
// never below 0.
package poddisruptionbudget

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Budget is a PodDisruptionBudget's spec: set exactly one of the two, as "2" or "50%".
type Budget struct {
	MinAvailable   string
	MaxUnavailable string
}

// scaled resolves "2" or "50%" of total, rounding a percentage up.
func scaled(value string, total int) (int, error) {
	if p, ok := strings.CutSuffix(value, "%"); ok {
		n, err := strconv.Atoi(p)
		if err != nil {
			return 0, err
		}
		return int(math.Ceil(float64(n) * float64(total) / 100)), nil
	}
	return strconv.Atoi(value)
}

// DesiredHealthy is how many Ready Pods the budget keeps, given the desired replicas.
func (b Budget) DesiredHealthy(replicas int) (int, error) {
	if (b.MinAvailable == "") == (b.MaxUnavailable == "") {
		return 0, fmt.Errorf("set exactly one of minAvailable and maxUnavailable")
	}
	if b.MinAvailable != "" {
		return scaled(b.MinAvailable, replicas)
	}
	maxUnavailable, err := scaled(b.MaxUnavailable, replicas)
	return max(0, replicas-maxUnavailable), err
}

// DisruptionsAllowed is how many more Pods an eviction may take right now.
func (b Budget) DisruptionsAllowed(replicas, healthy int) (int, error) {
	desired, err := b.DesiredHealthy(replicas)
	if err != nil || replicas <= 0 {
		return 0, err
	}
	return max(0, healthy-desired), nil
}

// Client calls the Eviction API at Base (for example https://kubernetes.default.svc) with HTTP,
// which carries the credentials.
type Client struct {
	Base string
	HTTP *http.Client
}

// Evict asks to evict one Pod. It returns true when the Pod is being deleted, false on 429 (the
// budget refused this time), and an error otherwise.
func (c Client) Evict(ctx context.Context, namespace, pod string) (bool, error) {
	body, _ := json.Marshal(map[string]any{
		"apiVersion": "policy/v1",
		"kind":       "Eviction",
		"metadata":   map[string]string{"name": pod, "namespace": namespace},
	})
	url := fmt.Sprintf("%s/api/v1/namespaces/%s/pods/%s/eviction", c.Base, namespace, pod)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return false, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK, http.StatusCreated, http.StatusNotFound:
		return true, nil
	case http.StatusTooManyRequests:
		return false, nil
	}
	return false, fmt.Errorf("evict %s/%s: %s", namespace, pod, resp.Status)
}

// EvictAll evicts every Pod, retrying each 429 after wait, until all are accepted or ctx ends.
// It returns how many 429s each Pod got.
func (c Client) EvictAll(ctx context.Context, namespace string, pods []string, wait time.Duration) (map[string]int, error) {
	refused := map[string]int{}
	left := append([]string(nil), pods...)
	for len(left) > 0 {
		var again []string
		for _, pod := range left {
			ok, err := c.Evict(ctx, namespace, pod)
			if err != nil {
				return refused, err
			}
			if !ok {
				refused[pod]++
				again = append(again, pod)
			}
		}
		if left = again; len(left) == 0 {
			break
		}
		select {
		case <-ctx.Done():
			return refused, fmt.Errorf("%d Pods not evicted: %w", len(left), ctx.Err())
		case <-time.After(wait):
		}
	}
	return refused, nil
}
