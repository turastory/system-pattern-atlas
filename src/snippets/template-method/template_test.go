package templatemethod

import (
	"sort"
	"testing"
)

const products = "ABC-1\t1200\nABD-2\t800\nbad\t5\nABE-3\t300\n"

func TestRunWithFuncs(t *testing.T) {
	var saved []Product
	r, err := Run(Funcs{ParseFunc: ParseTSV, ValidateFunc: ValidSKU}, products, func(p Product) {
		saved = append(saved, p)
	})
	if err != nil || r != (Report{Imported: 3, Skipped: 1}) || len(saved) != 3 {
		t.Fatalf("%+v %v %v", r, err, saved)
	}
}

func TestEmbeddedBaseDoesNotCallTheOuterParse(t *testing.T) {
	_, err := TSVJob{}.Run(products, func(Product) {})
	if err == nil || err.Error() != `bad line "ABC-1\t1200"` {
		t.Fatalf("expected BaseJob's CSV parser, got %v", err)
	}
}

func TestPassingTheOuterTypeAsStepsWorks(t *testing.T) {
	r, err := Run(TSVJob{}, products, func(Product) {})
	if err != nil || r.Imported != 3 {
		t.Fatalf("%+v %v", r, err)
	}
}

// sort.Sort is a template method from the standard library: the algorithm is fixed and the
// caller supplies Len, Less and Swap.
type byPrice []Product

func (s byPrice) Len() int           { return len(s) }
func (s byPrice) Less(i, j int) bool { return s[i].Price < s[j].Price }
func (s byPrice) Swap(i, j int)      { s[i], s[j] = s[j], s[i] }

func TestSortInterfaceIsTheSameShape(t *testing.T) {
	items := byPrice{{"A", 3}, {"B", 1}, {"C", 2}}
	sort.Sort(items)
	if items[0].SKU != "B" || items[2].SKU != "A" {
		t.Fatal(items)
	}
}
