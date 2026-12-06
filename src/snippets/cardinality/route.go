// Package cardinality keeps a metric label bounded: it labels a request with the route template
// it matched ("/users/{id}") instead of the raw path ("/users/48213").
//
// Every distinct label value is a separate time series. A raw path that carries an id makes one
// series per id, so the number of series grows with the number of users. A template makes one
// series per route. Values that match no template become "other", so a scanner requesting random
// paths cannot create series either. Put the id itself in a log field or a trace attribute.
//
// The recorded cardinality runs on this page labelled requests with Routes.Label in the
// template case and with the raw path in the other.
package cardinality

import "strings"

// Other is the label for paths that match no template.
const Other = "other"

// Routes is a fixed set of route templates. A segment in braces matches any one path segment.
type Routes struct {
	templates []string
	segments  [][]string
}

// NewRoutes takes templates such as "/users/{id}" or "/users/{id}/orders/{order}".
func NewRoutes(templates ...string) Routes {
	r := Routes{templates: templates}
	for _, t := range templates {
		r.segments = append(r.segments, split(t))
	}
	return r
}

// Label is the template that path matches, or Other. The first matching template wins.
func (r Routes) Label(path string) string {
	if i := strings.IndexAny(path, "?#"); i >= 0 {
		path = path[:i]
	}
	parts := split(path)
	for i, segs := range r.segments {
		if matches(segs, parts) {
			return r.templates[i]
		}
	}
	return Other
}

func split(path string) []string {
	return strings.Split(strings.Trim(path, "/"), "/")
}

func matches(template, parts []string) bool {
	if len(template) != len(parts) {
		return false
	}
	for i, seg := range template {
		isParam := strings.HasPrefix(seg, "{") && strings.HasSuffix(seg, "}")
		if isParam {
			if parts[i] == "" {
				return false
			}
			continue
		}
		if seg != parts[i] {
			return false
		}
	}
	return true
}
