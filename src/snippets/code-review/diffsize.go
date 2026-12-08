// Package codereview sizes a pull request from `git diff --numstat base head` before anyone
// reviews it. Google's code review guide calls about 100 lines usually reasonable and about 1000
// lines usually too large, and counts how many files a change spreads across; a check like this
// can ask the author to split a change but cannot judge whether it is one self-contained change.
package codereview

import (
	"bufio"
	"fmt"
	"strconv"
	"strings"
)

// Size is the diff of one pull request.
type Size struct {
	Files   int
	Added   int
	Removed int
	Dirs    []string // top-level directories touched, in first-seen order
}

// Lines is every added and removed line.
func (s Size) Lines() int { return s.Added + s.Removed }

// ParseNumstat reads `git diff --numstat` output. Binary files ("-") count as files with no lines.
func ParseNumstat(out string) (Size, error) {
	var s Size
	seen := map[string]bool{}
	sc := bufio.NewScanner(strings.NewReader(out))
	for sc.Scan() {
		line := sc.Text()
		if strings.TrimSpace(line) == "" {
			continue
		}
		f := strings.SplitN(line, "\t", 3)
		if len(f) != 3 {
			return Size{}, fmt.Errorf("numstat line %q", line)
		}
		for i, field := range f[:2] {
			if field == "-" {
				continue
			}
			n, err := strconv.Atoi(field)
			if err != nil {
				return Size{}, fmt.Errorf("numstat line %q: %w", line, err)
			}
			if i == 0 {
				s.Added += n
			} else {
				s.Removed += n
			}
		}
		s.Files++
		dir, _, _ := strings.Cut(f[2], "/")
		if !seen[dir] {
			seen[dir] = true
			s.Dirs = append(s.Dirs, dir)
		}
	}
	return s, sc.Err()
}

// Limits are the line counts a team treats as reasonable and as too large.
type Limits struct{ Reasonable, TooLarge int }

// Verdict is "ok", "large" (above Reasonable) or "split" (TooLarge or above).
func (l Limits) Verdict(s Size) string {
	switch {
	case s.Lines() >= l.TooLarge:
		return "split"
	case s.Lines() > l.Reasonable:
		return "large"
	default:
		return "ok"
	}
}
