// Package templatemethod shows a template method in Go, which has no inheritance. The skeleton
// is a function; the steps come in as a struct of functions or as an interface, the way
// sort.Sort takes a sort.Interface. Embedding a base type does not give a template method: the
// promoted method's receiver is the inner type, so it never calls the outer type's steps.
package templatemethod

import (
	"fmt"
	"strconv"
	"strings"
)

type Product struct {
	SKU   string
	Price int
}

type Report struct{ Imported, Skipped int }

// Steps is what a job supplies. Run calls them in a fixed order.
type Steps interface {
	Parse(text string) ([]Product, error)
	Validate(p Product) bool
}

// Run is the skeleton: parse, validate, save, report.
func Run(s Steps, text string, save func(Product)) (Report, error) {
	rows, err := s.Parse(text)
	if err != nil {
		return Report{}, err
	}
	var r Report
	for _, row := range rows {
		if !s.Validate(row) {
			r.Skipped++
			continue
		}
		save(row)
		r.Imported++
	}
	return r, nil
}

// Funcs adapts plain functions to Steps, so a job can be a struct literal.
type Funcs struct {
	ParseFunc    func(string) ([]Product, error)
	ValidateFunc func(Product) bool
}

func (f Funcs) Parse(text string) ([]Product, error) { return f.ParseFunc(text) }
func (f Funcs) Validate(p Product) bool              { return f.ValidateFunc(p) }

func ParseTSV(text string) ([]Product, error) { return parse(text, "\t") }
func ParseCSV(text string) ([]Product, error) { return parse(text, ",") }

func parse(text, sep string) ([]Product, error) {
	var out []Product
	for _, line := range strings.Split(strings.TrimSpace(text), "\n") {
		sku, price, ok := strings.Cut(line, sep)
		if !ok {
			return nil, fmt.Errorf("bad line %q", line)
		}
		n, err := strconv.Atoi(strings.TrimSpace(price))
		if err != nil {
			return nil, err
		}
		out = append(out, Product{SKU: strings.TrimSpace(sku), Price: n})
	}
	return out, nil
}

func ValidSKU(p Product) bool {
	return len(p.SKU) > 4 && p.SKU[3] == '-' && strings.ToUpper(p.SKU[:3]) == p.SKU[:3]
}

/* ---------- The trap: embedding is not subclassing ---------- */

// BaseJob reads CSV. Its Run calls b.Parse, and b is always the BaseJob.
type BaseJob struct{}

func (BaseJob) Parse(text string) ([]Product, error) { return ParseCSV(text) }
func (BaseJob) Validate(p Product) bool              { return ValidSKU(p) }
func (b BaseJob) Run(text string, save func(Product)) (Report, error) {
	return Run(b, text, save)
}

// TSVJob "overrides" Parse. TSVJob.Run is BaseJob.Run, which still parses CSV; pass the
// TSVJob itself to Run to get its Parse.
type TSVJob struct{ BaseJob }

func (TSVJob) Parse(text string) ([]Product, error) { return ParseTSV(text) }
