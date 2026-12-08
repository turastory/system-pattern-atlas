// Package semanticversioning applies Semantic Versioning to a Go module. A breaking change gets a
// new major version, and from v2 on the module path ends in a major version suffix such as /v2
// (https://go.dev/ref/mod#major-version-suffixes). The new major is a different module path, so
// `go get example.com/money@latest` stays on v1 and a program can import v1 and v2 side by side.
package semanticversioning

import (
	"fmt"
	"strconv"
	"strings"
)

// Change is what a release does to the module's public API.
type Change int

const (
	Fix      Change = iota // backward compatible bug fix: patch
	Feature                // backward compatible new functionality: minor
	Breaking               // backward incompatible change: major
)

// Version is a release version such as v1.3.1, without pre-release or build parts.
type Version struct{ Major, Minor, Patch int }

// Parse reads "v1.3.1".
func Parse(s string) (Version, error) {
	parts := strings.Split(strings.TrimPrefix(s, "v"), ".")
	if !strings.HasPrefix(s, "v") || len(parts) != 3 {
		return Version{}, fmt.Errorf("not a release version: %q", s)
	}
	var n [3]int
	for i, p := range parts {
		v, err := strconv.Atoi(p)
		if err != nil || v < 0 || (len(p) > 1 && p[0] == '0') {
			return Version{}, fmt.Errorf("not a release version: %q", s)
		}
		n[i] = v
	}
	return Version{n[0], n[1], n[2]}, nil
}

func (v Version) String() string { return fmt.Sprintf("v%d.%d.%d", v.Major, v.Minor, v.Patch) }

// Next is the version after v for a change. In v0 anything may change, so a breaking change
// bumps the minor there.
func (v Version) Next(c Change) Version {
	switch {
	case c == Breaking && v.Major > 0:
		return Version{v.Major + 1, 0, 0}
	case c == Breaking || c == Feature:
		return Version{v.Major, v.Minor + 1, 0}
	default:
		return Version{v.Major, v.Minor, v.Patch + 1}
	}
}

// ModulePath is the module path for a major version: base for v0 and v1, base/vN from v2.
func ModulePath(base string, major int) string {
	if major < 2 {
		return base
	}
	return fmt.Sprintf("%s/v%d", base, major)
}

// CheckModulePath reports whether a module path may be released at version: the go command
// rejects a v2 or later version whose go.mod does not carry the matching suffix.
func CheckModulePath(path, version string) error {
	v, err := Parse(version)
	if err != nil {
		return err
	}
	base, suffix := path, 0
	if i := strings.LastIndex(path, "/v"); i >= 0 {
		if n, err := strconv.Atoi(path[i+2:]); err == nil && n >= 2 {
			base, suffix = path[:i], n
		}
	}
	if want := ModulePath(base, v.Major); want != path || (suffix != 0 && suffix != v.Major) {
		return fmt.Errorf("%s@%s: module path must be %s", path, version, want)
	}
	return nil
}
