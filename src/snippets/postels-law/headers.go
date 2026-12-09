// Package postelslaw parses an HTTP/1.1 field section (the header lines after the start line) in
// two ways: strictly, as RFC 9112 asks a server to, and with a chosen set of tolerances.
//
// Each tolerance accepts one sender mistake that RFC 9112 names:
//   - whitespace between the field name and the colon (section 5.1: a server MUST reject it)
//   - obsolete line folding (section 5.2: reject, or replace each fold with spaces)
//   - a bare LF as the line end (section 2.2: a recipient MAY accept it)
//   - Content-Length lines with different values (section 6.3: an unrecoverable error)
//
// A tolerant parser hides the sender's mistake, so the sender never learns of it. Two tolerant
// parsers that resolve the same mistake differently read the same bytes as different messages.
package postelslaw

import (
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
)

// Duplicates says what to do with Content-Length lines that disagree.
type Duplicates int

const (
	// RejectConflict treats disagreeing Content-Length values as an error, as RFC 9112 requires.
	RejectConflict Duplicates = iota
	// FirstWins keeps the first Content-Length value.
	FirstWins
	// LastWins keeps the last Content-Length value.
	LastWins
)

// Tolerance lists the sender mistakes a parser accepts. The zero value is strict.
type Tolerance struct {
	IsSpaceBeforeColonAllowed bool
	IsObsFoldAllowed          bool
	IsBareLFAllowed           bool
	ContentLength             Duplicates
}

// Lenient accepts every mistake above and keeps the first Content-Length.
var Lenient = Tolerance{
	IsSpaceBeforeColonAllowed: true,
	IsObsFoldAllowed:          true,
	IsBareLFAllowed:           true,
	ContentLength:             FirstWins,
}

// Mistake names one sender mistake. Errors from Parse wrap it so a caller can count them.
type Mistake string

const (
	SpaceBeforeColon Mistake = "space-before-colon"
	ObsFold          Mistake = "obs-fold"
	BareLF           Mistake = "bare-lf"
	ConflictLength   Mistake = "conflicting-content-length"
)

// Mistakes lists every mistake in a fixed order.
var Mistakes = []Mistake{SpaceBeforeColon, ObsFold, BareLF, ConflictLength}

func (m Mistake) Error() string { return string(m) }

// Allows reports whether t accepts mistake m.
func (t Tolerance) Allows(m Mistake) bool {
	switch m {
	case SpaceBeforeColon:
		return t.IsSpaceBeforeColonAllowed
	case ObsFold:
		return t.IsObsFoldAllowed
	case BareLF:
		return t.IsBareLFAllowed
	default:
		return t.ContentLength != RejectConflict
	}
}

// Field is one parsed field line.
type Field struct{ Name, Value string }

// Message is a parsed field section.
type Message struct {
	Fields        []Field
	ContentLength int // -1 when absent
}

// Parse reads a field section that ends with an empty line. The error wraps the Mistake that made
// a strict reading fail.
func Parse(raw string, t Tolerance) (Message, error) {
	lines, err := splitLines(raw, t)
	if err != nil {
		return Message{}, err
	}
	msg := Message{ContentLength: -1}
	var lengths []int
	for _, line := range lines {
		if line[0] == ' ' || line[0] == '\t' {
			if !t.IsObsFoldAllowed || len(msg.Fields) == 0 {
				return Message{}, fmt.Errorf("line %q: %w", line, ObsFold)
			}
			last := &msg.Fields[len(msg.Fields)-1]
			last.Value += " " + strings.TrimSpace(line)
			continue
		}
		name, value, ok := strings.Cut(line, ":")
		if !ok || name == "" {
			return Message{}, fmt.Errorf("line %q: no field name", line)
		}
		if strings.TrimRight(name, " \t") != name {
			if !t.IsSpaceBeforeColonAllowed {
				return Message{}, fmt.Errorf("field %q: %w", name, SpaceBeforeColon)
			}
			name = strings.TrimRight(name, " \t")
		}
		msg.Fields = append(msg.Fields, Field{Name: name, Value: strings.TrimSpace(value)})
	}
	for _, f := range msg.Fields {
		if strings.EqualFold(f.Name, "Content-Length") {
			n, err := strconv.Atoi(f.Value)
			if err != nil || n < 0 {
				return Message{}, fmt.Errorf("Content-Length %q: not a number", f.Value)
			}
			lengths = append(lengths, n)
		}
	}
	if len(lengths) > 0 {
		msg.ContentLength = lengths[0]
		if slices.ContainsFunc(lengths, func(n int) bool { return n != lengths[0] }) {
			switch t.ContentLength {
			case RejectConflict:
				return Message{}, fmt.Errorf("Content-Length %v: %w", lengths, ConflictLength)
			case LastWins:
				msg.ContentLength = lengths[len(lengths)-1]
			}
		}
	}
	return msg, nil
}

// splitLines cuts raw at CRLF (or bare LF when allowed) up to the empty line that ends the section.
func splitLines(raw string, t Tolerance) ([]string, error) {
	var lines []string
	for {
		i := strings.IndexByte(raw, '\n')
		if i < 0 {
			return nil, errors.New("field section has no empty line at the end")
		}
		line := raw[:i]
		if strings.HasSuffix(line, "\r") {
			line = line[:len(line)-1]
		} else if !t.IsBareLFAllowed {
			return nil, fmt.Errorf("line %q: %w", line, BareLF)
		}
		raw = raw[i+1:]
		if line == "" {
			return lines, nil
		}
		lines = append(lines, line)
	}
}
