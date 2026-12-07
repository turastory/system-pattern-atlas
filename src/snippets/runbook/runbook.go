// Package runbook runs the steps of a runbook as code. Each step reports whether to go on; the
// runner stops at the first failed step and records why, so a missing answer never reads as a
// good one.
package runbook

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"time"
)

// Kind says what a step does: look at the system, change it, or confirm the change worked.
type Kind string

const (
	Check  Kind = "check"
	Action Kind = "action"
	Verify Kind = "verify"
)

// Step is one numbered line of the runbook.
type Step struct {
	ID    string
	Kind  Kind
	Title string
	Run   func(ctx context.Context) (detail string, err error)
}

// Record is what happened in one step.
type Record struct {
	ID     string
	Kind   Kind
	Start  time.Duration
	End    time.Duration
	OK     bool
	Detail string
}

// Report is the whole run. Outcome is "fixed" when every step passed, "stopped" otherwise.
type Report struct {
	Outcome   string
	StoppedAt string
	Steps     []Record
}

// Run executes the steps in order and stops at the first error.
func Run(ctx context.Context, steps []Step, now func() time.Time) Report {
	origin := now()
	report := Report{Outcome: "fixed"}
	for _, step := range steps {
		start := now().Sub(origin)
		detail, err := step.Run(ctx)
		record := Record{ID: step.ID, Kind: step.Kind, Start: start, End: now().Sub(origin), OK: err == nil, Detail: detail}
		if err != nil {
			record.Detail = err.Error()
		}
		report.Steps = append(report.Steps, record)
		if err != nil {
			report.Outcome = "stopped"
			report.StoppedAt = step.ID
			return report
		}
	}
	return report
}

// vectorResponse is the part of a Prometheus /api/v1/query answer an instant vector needs.
type vectorResponse struct {
	Status string `json:"status"`
	Data   struct {
		ResultType string `json:"resultType"`
		Result     []struct {
			Metric map[string]string `json:"metric"`
			Value  [2]any            `json:"value"`
		} `json:"result"`
	} `json:"data"`
}

// SingleValue reads the one series a runbook query must return. Prometheus answers a query for
// a metric that does not exist (renamed, not scraped) with status success and an empty vector,
// so an empty answer is an error here, not zero.
func SingleValue(query string, body []byte) (float64, error) {
	var resp vectorResponse
	if err := json.Unmarshal(body, &resp); err != nil {
		return 0, fmt.Errorf("decode answer for %s: %w", query, err)
	}
	if resp.Status != "success" {
		return 0, fmt.Errorf("query %s: status %s", query, resp.Status)
	}
	switch n := len(resp.Data.Result); {
	case n == 0:
		return 0, fmt.Errorf("no series for %s: is the metric renamed or not scraped? stop and escalate", query)
	case n > 1:
		return 0, fmt.Errorf("%d series for %s", n, query)
	}
	text, ok := resp.Data.Result[0].Value[1].(string)
	if !ok {
		return 0, fmt.Errorf("value of %s is not a string", query)
	}
	return strconv.ParseFloat(text, 64)
}
