package codereview

import (
	"reflect"
	"testing"
)

// The numstat of the recorded big pull request (research/verify/code-review, results.tsv pr_big).
const bigPR = "4\t0\tapi/handlers.go\n42\t0\tapi/refund.go\n35\t0\tapi/refund_test.go\n" +
	"49\t0\tbilling/refund.go\n41\t0\tbilling/refund_test.go\n10\t0\tdb/migrations/0007_refunds.sql\n" +
	"1\t1\tdocs/README.md\n14\t0\tdocs/refunds.md\n34\t0\tweb/src/RefundButton.tsx\n"

func TestParseNumstat(t *testing.T) {
	s, err := ParseNumstat(bigPR)
	if err != nil {
		t.Fatal(err)
	}
	want := Size{Files: 9, Added: 230, Removed: 1, Dirs: []string{"api", "billing", "db", "docs", "web"}}
	if !reflect.DeepEqual(s, want) {
		t.Fatalf("ParseNumstat = %+v, want %+v", s, want)
	}
}

func TestParseNumstatBinaryAndErrors(t *testing.T) {
	s, err := ParseNumstat("-\t-\tweb/logo.png\n3\t1\tweb/a.ts\n")
	if err != nil || s.Files != 2 || s.Lines() != 4 {
		t.Fatalf("got %+v, %v", s, err)
	}
	if _, err := ParseNumstat("x\t1\ta.go\n"); err == nil {
		t.Fatal("accepted a non-numeric count")
	}
}

func TestVerdict(t *testing.T) {
	l := Limits{Reasonable: 100, TooLarge: 1000}
	cases := map[int]string{90: "ok", 100: "ok", 231: "large", 1000: "split"}
	for lines, want := range cases {
		if got := l.Verdict(Size{Added: lines}); got != want {
			t.Errorf("Verdict(%d lines) = %s, want %s", lines, got, want)
		}
	}
}
