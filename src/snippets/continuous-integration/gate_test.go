package continuousintegration

import (
	"context"
	"testing"
)

func TestRunStopsAtTheFirstFailingStep(t *testing.T) {
	steps := []Step{
		{Name: "Vet", Run: "echo vetted"},
		{Name: "Build", Run: "echo 'undefined: price.Total' >&2; exit 1"},
		{Name: "Test", Run: "echo should not run"},
	}
	b := Run(context.Background(), t.TempDir(), steps)
	if b.Green(steps) {
		t.Fatal("want a red build")
	}
	if got := b.FailedStep(); got != "Build" {
		t.Fatalf("failed step %q, want Build", got)
	}
	if len(b.Steps) != 2 {
		t.Fatalf("ran %d steps, want 2", len(b.Steps))
	}
	if b.Steps[1].Output != "undefined: price.Total" {
		t.Fatalf("output %q", b.Steps[1].Output)
	}
}

func TestRunIsGreenWhenEveryStepPasses(t *testing.T) {
	steps := []Step{{Name: "Vet", Run: "true"}, {Name: "Build", Run: "true"}, {Name: "Test", Run: "true"}}
	b := Run(context.Background(), t.TempDir(), steps)
	if !b.Green(steps) || b.FailedStep() != "" {
		t.Fatalf("want green, got %+v", b)
	}
}

func TestRunRunsInTheGivenDirectory(t *testing.T) {
	dir := t.TempDir()
	b := Run(context.Background(), dir, []Step{{Name: "Where", Run: "pwd -P"}})
	if !b.Steps[0].OK || b.Steps[0].Output == "" {
		t.Fatalf("got %+v", b)
	}
}
