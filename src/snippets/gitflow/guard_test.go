package gitflow

import (
	"os"
	"path/filepath"
	"testing"
)

// repo builds a small git-flow history in a temp dir: develop off main, release 1.0.0, then a
// hotfix 1.0.1 merged into main and tagged, and a new feature on develop.
func repo(t *testing.T) Git {
	t.Helper()
	dir := t.TempDir()
	git := InDir(dir)
	run := func(args ...string) {
		t.Helper()
		if _, err := git(args...); err != nil {
			t.Fatal(err)
		}
	}
	write := func(name, text string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
		run("add", name)
	}
	run("init", "-q", "-b", "main")
	run("config", "user.name", "shop")
	run("config", "user.email", "shop@example.com")
	write("VERSION", "0.1.0\n")
	run("commit", "-q", "-m", "base")
	run("checkout", "-q", "-b", "develop")
	run("checkout", "-q", "-b", "release-1.0.0")
	write("VERSION", "1.0.0\n")
	run("commit", "-q", "-m", "Bumped version number to 1.0.0")
	for _, into := range []string{"main", "develop"} {
		run("checkout", "-q", into)
		run("merge", "-q", "--no-ff", "-m", "release 1.0.0", "release-1.0.0")
	}
	run("tag", "-a", "1.0.0", "-m", "1.0.0", "main")
	run("checkout", "-q", "-b", "hotfix-1.0.1", "main")
	write("fix.txt", "free shipping from the line\n")
	run("commit", "-q", "-m", "Fix free shipping at the line")
	run("checkout", "-q", "main")
	run("merge", "-q", "--no-ff", "-m", "hotfix 1.0.1", "hotfix-1.0.1")
	run("tag", "-a", "1.0.1", "-m", "1.0.1")
	run("checkout", "-q", "develop")
	write("feature.txt", "coupons\n")
	run("commit", "-q", "-m", "Add coupons")
	return git
}

func TestMissingFindsAHotfixNotMergedIntoDevelop(t *testing.T) {
	git := repo(t)
	missing, err := Missing(git, "develop")
	if err != nil {
		t.Fatal(err)
	}
	fix, _ := git("rev-parse", "hotfix-1.0.1")
	if len(missing) != 1 || len(missing["1.0.1"]) != 1 || missing["1.0.1"][0] != fix {
		t.Fatalf("missing = %v, want 1.0.1: [%s]", missing, fix)
	}
}

func TestMissingIsEmptyOnceTheHotfixIsMergedBack(t *testing.T) {
	git := repo(t)
	if _, err := git("merge", "-q", "--no-ff", "-m", "hotfix 1.0.1", "hotfix-1.0.1"); err != nil {
		t.Fatal(err)
	}
	missing, err := Missing(git, "develop")
	if err != nil {
		t.Fatal(err)
	}
	if len(missing) != 0 {
		t.Fatalf("missing = %v, want none", missing)
	}
}
