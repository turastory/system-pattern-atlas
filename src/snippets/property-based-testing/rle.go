// Package propertybasedtesting holds two small functions and the properties that check them:
// a run-length encoder whose decoder must give every text back (a roundtrip), and a split of an
// amount in cents whose shares must add up to the amount (an invariant). rle_test.go checks the
// properties with testing/quick and a generator that builds texts from runs of one letter.
package propertybasedtesting

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

var letters = regexp.MustCompile(`^[a-z]*$`)
var pairs = regexp.MustCompile(`(\d+)([a-z])`)

// Encode turns "aaab" into "3a1b". Only letters a-z are allowed: a digit would read as a count.
func Encode(text string) (string, error) {
	if !letters.MatchString(text) {
		return "", fmt.Errorf("encode: letters a-z only, got %q", text)
	}
	var b strings.Builder
	for i := 0; i < len(text); {
		j := i
		for j < len(text) && text[j] == text[i] {
			j++
		}
		fmt.Fprintf(&b, "%d%c", j-i, text[i])
		i = j
	}
	return b.String(), nil
}

// Decode turns "3a1b" into "aaab". A count can have more than one digit ("12a").
func Decode(encoded string) string {
	var b strings.Builder
	for _, m := range pairs.FindAllStringSubmatch(encoded, -1) {
		n, _ := strconv.Atoi(m[1]) // \d+ always parses
		b.WriteString(strings.Repeat(m[2], n))
	}
	return b.String()
}

// Roundtrips is the roundtrip property: Decode(Encode(text)) gives text back.
func Roundtrips(text string) bool {
	encoded, err := Encode(text)
	return err == nil && Decode(encoded) == text
}

// SplitCents splits totalCents into n shares; the first totalCents%n shares get the extra cent.
func SplitCents(totalCents int64, n int) ([]int64, error) {
	if totalCents < 0 || n < 1 {
		return nil, fmt.Errorf("split: totalCents %d and n %d must be >= 0 and >= 1", totalCents, n)
	}
	base, extra := totalCents/int64(n), totalCents%int64(n)
	shares := make([]int64, n)
	for i := range shares {
		shares[i] = base
		if int64(i) < extra {
			shares[i]++
		}
	}
	return shares, nil
}

// SplitHolds is the invariant: n shares that add up to totalCents and differ by at most one cent.
func SplitHolds(totalCents int64, n int) bool {
	shares, err := SplitCents(totalCents, n)
	if err != nil || len(shares) != n {
		return false
	}
	var sum, lo, hi int64 = 0, shares[0], shares[0]
	for _, s := range shares {
		sum += s
		lo, hi = min(lo, s), max(hi, s)
	}
	return sum == totalCents && hi-lo <= 1
}
