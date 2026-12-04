package timeorderedid

import (
	"bytes"
	"strings"
	"testing"
	"time"
)

type counting struct{ next byte }

func (c *counting) Read(p []byte) (int, error) {
	for i := range p {
		c.next = c.next*73 + 41
		p[i] = c.next
	}
	return len(p), nil
}

func TestVersionVariantAndTime(t *testing.T) {
	at := time.UnixMilli(1_733_000_000_123)
	g := NewGenerator(func() time.Time { return at }, &counting{})
	u, err := g.Next()
	if err != nil {
		t.Fatal(err)
	}
	if u[6]>>4 != 7 || u[8]>>6 != 0b10 {
		t.Fatalf("version/variant wrong in %s", u)
	}
	if !u.Time().Equal(at) {
		t.Fatalf("Time() = %v, want %v", u.Time(), at)
	}
	if !strings.HasPrefix(u.String(), "0193") {
		t.Fatalf("String() = %s", u)
	}
}

func TestNeverGoesBackwards(t *testing.T) {
	now := time.UnixMilli(1_733_000_000_000)
	g := NewGenerator(func() time.Time { return now }, &counting{})
	var last UUID
	for i := 0; i < 5000; i++ {
		if i == 4500 {
			now = now.Add(-time.Second) // the clock is set back
		}
		u, err := g.Next()
		if err != nil {
			t.Fatal(err)
		}
		if i > 0 && bytes.Compare(u[:], last[:]) <= 0 {
			t.Fatalf("id %d (%s) is not after %s", i, u, last)
		}
		last = u
	}
}
