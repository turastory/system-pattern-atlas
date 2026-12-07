package runbook

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

func fakeClock() func() time.Time {
	t := time.Unix(0, 0)
	return func() time.Time {
		t = t.Add(time.Second)
		return t
	}
}

func step(id string, err error) Step {
	return Step{ID: id, Kind: Check, Run: func(context.Context) (string, error) { return id, err }}
}

func TestRunStopsAtTheFirstFailedStep(t *testing.T) {
	ran := false
	steps := []Step{
		step("confirm", nil),
		step("df", errors.New("df failed")),
		{ID: "delete", Kind: Action, Run: func(context.Context) (string, error) { ran = true; return "", nil }},
	}
	report := Run(context.Background(), steps, fakeClock())
	if report.Outcome != "stopped" || report.StoppedAt != "df" {
		t.Fatalf("outcome %s at %s", report.Outcome, report.StoppedAt)
	}
	if ran {
		t.Fatal("ran the delete after a failed check")
	}
	if len(report.Steps) != 2 || report.Steps[1].Detail != "df failed" {
		t.Fatalf("steps %+v", report.Steps)
	}
}

func TestRunReportsFixedWhenEveryStepPasses(t *testing.T) {
	report := Run(context.Background(), []Step{step("a", nil), step("b", nil)}, fakeClock())
	if report.Outcome != "fixed" || len(report.Steps) != 2 {
		t.Fatalf("report %+v", report)
	}
	if report.Steps[1].Start <= report.Steps[0].Start {
		t.Fatal("steps out of order")
	}
}

func TestSingleValueTreatsAnEmptyAnswerAsAnError(t *testing.T) {
	empty := []byte(`{"status":"success","data":{"resultType":"vector","result":[]}}`)
	_, err := SingleValue("sum(rate(app_write_errors_total[1m]))", empty)
	if err == nil || !strings.Contains(err.Error(), "no series") {
		t.Fatalf("err %v", err)
	}
}

func TestSingleValueReadsOneSeries(t *testing.T) {
	body := []byte(`{"status":"success","data":{"resultType":"vector","result":[{"metric":{},"value":[1765000000,"4.8"]}]}}`)
	got, err := SingleValue("q", body)
	if err != nil || got != 4.8 {
		t.Fatalf("got %v, %v", got, err)
	}
}
