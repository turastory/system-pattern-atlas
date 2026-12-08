// Package continuousintegration runs an integration build: the steps of a CI workflow, in order,
// on a checkout of the merged code. The first failing step fails the build and the rest do not
// run, so the result names the step that broke. The continuous-integration entry ran the steps of
// ci.yml with it on every merge of its recorded git histories.
package continuousintegration

import (
	"bytes"
	"context"
	"os/exec"
	"strings"
)

// Step is one `run:` step of the workflow.
type Step struct {
	Name string
	Run  string
}

// StepResult is what one step did. Output holds the last 20 lines it printed.
type StepResult struct {
	Name   string
	OK     bool
	Output string
}

// Build is the outcome of one integration build.
type Build struct {
	Steps []StepResult
}

// Green reports whether every step ran and passed.
func (b Build) Green(steps []Step) bool {
	if len(b.Steps) != len(steps) {
		return false
	}
	for _, s := range b.Steps {
		if !s.OK {
			return false
		}
	}
	return true
}

// FailedStep is the name of the step that broke the build, or "" when none did.
func (b Build) FailedStep() string {
	for _, s := range b.Steps {
		if !s.OK {
			return s.Name
		}
	}
	return ""
}

// Run runs steps in dir with sh -c and stops at the first one that fails.
func Run(ctx context.Context, dir string, steps []Step) Build {
	var b Build
	for _, s := range steps {
		cmd := exec.CommandContext(ctx, "sh", "-c", s.Run)
		cmd.Dir = dir
		var out bytes.Buffer
		cmd.Stdout = &out
		cmd.Stderr = &out
		err := cmd.Run()
		b.Steps = append(b.Steps, StepResult{Name: s.Name, OK: err == nil, Output: tail(out.String(), 20)})
		if err != nil {
			break
		}
	}
	return b
}

func tail(s string, n int) string {
	lines := strings.Split(strings.TrimRight(s, "\n"), "\n")
	if len(lines) > n {
		lines = lines[len(lines)-n:]
	}
	return strings.Join(lines, "\n")
}
