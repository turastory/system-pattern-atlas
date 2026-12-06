package cardinality

import (
	"fmt"
	"testing"
)

func TestLabelUsesTheTemplate(t *testing.T) {
	r := NewRoutes("/users/{id}", "/users/{id}/orders/{order}", "/health")
	cases := map[string]string{
		"/users/48213":             "/users/{id}",
		"/users/48213/":            "/users/{id}",
		"/users/7/orders/9?page=2": "/users/{id}/orders/{order}",
		"/health":                  "/health",
		"/users/":                  Other,
		"/wp-login.php":            Other,
		"/users/7/orders":          Other,
	}
	for path, want := range cases {
		if got := r.Label(path); got != want {
			t.Errorf("Label(%q) = %q, want %q", path, got, want)
		}
	}
}

func TestLabelKeepsTheValueSetBounded(t *testing.T) {
	r := NewRoutes("/users/{id}", "/health")
	seen := map[string]bool{}
	for i := range 100_000 {
		seen[r.Label(fmt.Sprintf("/users/%d", i))] = true
		seen[r.Label(fmt.Sprintf("/random/%d", i))] = true
	}
	if len(seen) != 2 {
		t.Fatalf("%d distinct labels for 200,000 paths, want 2: %v", len(seen), seen)
	}
}
