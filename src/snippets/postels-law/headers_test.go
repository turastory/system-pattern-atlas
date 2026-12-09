package postelslaw

import (
	"errors"
	"testing"
)

const clean = "Host: example.com\r\nContent-Length: 5\r\n\r\n"

func TestStrictAcceptsAWellFormedSection(t *testing.T) {
	msg, err := Parse(clean, Tolerance{})
	if err != nil {
		t.Fatal(err)
	}
	if msg.ContentLength != 5 || len(msg.Fields) != 2 || msg.Fields[0] != (Field{"Host", "example.com"}) {
		t.Fatalf("got %+v", msg)
	}
}

func TestStrictRejectsEachMistakeAndLenientAcceptsIt(t *testing.T) {
	for _, c := range []struct {
		raw  string
		want Mistake
	}{
		{"Host : example.com\r\n\r\n", SpaceBeforeColon},
		{"X-Note: one\r\n two\r\n\r\n", ObsFold},
		{"Host: example.com\n\n", BareLF},
		{"Content-Length: 5\r\nContent-Length: 50\r\n\r\n", ConflictLength},
	} {
		_, err := Parse(c.raw, Tolerance{})
		if !errors.Is(err, c.want) {
			t.Errorf("strict %q: err = %v, want %v", c.raw, err, c.want)
		}
		if _, err := Parse(c.raw, Lenient); err != nil {
			t.Errorf("lenient %q: %v", c.raw, err)
		}
	}
}

func TestLenientRepairsWhatItAccepts(t *testing.T) {
	msg, _ := Parse("Host : example.com\r\nX-Note: one\r\n two\r\n\r\n", Lenient)
	if msg.Fields[0].Name != "Host" || msg.Fields[1].Value != "one two" {
		t.Fatalf("got %+v", msg.Fields)
	}
}

// Two tolerant readers of the same bytes disagree on where the body ends (RFC 9112 section 11.2).
func TestTwoLenientReadersDisagreeOnLength(t *testing.T) {
	raw := "Content-Length: 5\r\nContent-Length: 50\r\n\r\n"
	first, _ := Parse(raw, Tolerance{ContentLength: FirstWins})
	last, _ := Parse(raw, Tolerance{ContentLength: LastWins})
	if first.ContentLength != 5 || last.ContentLength != 50 {
		t.Fatalf("first %d, last %d", first.ContentLength, last.ContentLength)
	}
	same, err := Parse("Content-Length: 5\r\nContent-Length: 5\r\n\r\n", Tolerance{})
	if err != nil || same.ContentLength != 5 {
		t.Fatalf("equal values: %v %d", err, same.ContentLength)
	}
}

func TestAllows(t *testing.T) {
	for _, m := range Mistakes {
		if (Tolerance{}).Allows(m) || !Lenient.Allows(m) {
			t.Errorf("%s", m)
		}
	}
}
