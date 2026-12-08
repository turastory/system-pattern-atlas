// Package gitflow checks the rule a git-flow hotfix depends on: a hotfix is merged into main and
// tagged there, and must also be merged into develop (or the open release branch), or the next
// release ships without it. Missing lists, for every release tag, the commits that are not
// reachable from a branch head. The gitflow entry ran the same check (release-guard.yml) on the
// release branch of its recorded histories.
package gitflow

import (
	"fmt"
	"os/exec"
	"regexp"
	"strings"
)

// releaseTag matches the tags git-flow puts on main, such as 1.0.1.
var releaseTag = regexp.MustCompile(`^\d+\.\d+\.\d+$`)

// Git runs git in a repository and returns its trimmed output.
type Git func(args ...string) (string, error)

// InDir runs the git on PATH in dir.
func InDir(dir string) Git {
	return func(args ...string) (string, error) {
		out, err := exec.Command("git", append([]string{"-C", dir}, args...)...).CombinedOutput()
		if err != nil {
			return "", fmt.Errorf("git %s: %w: %s", strings.Join(args, " "), err, out)
		}
		return strings.TrimSpace(string(out)), nil
	}
}

// Missing returns, per release tag, the non-merge commits reachable from the tag and not from
// head. An empty map means head contains every released change.
func Missing(git Git, head string) (map[string][]string, error) {
	tags, err := git("tag", "--list")
	if err != nil {
		return nil, err
	}
	missing := map[string][]string{}
	for _, tag := range strings.Fields(tags) {
		if !releaseTag.MatchString(tag) {
			continue
		}
		out, err := git("rev-list", "--no-merges", tag, "^"+head)
		if err != nil {
			return nil, err
		}
		if commits := strings.Fields(out); len(commits) > 0 {
			missing[tag] = commits
		}
	}
	return missing, nil
}
