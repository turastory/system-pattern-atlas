package lawofdemeter

import (
	"go/ast"
	"go/parser"
	"go/token"
	"slices"
	"testing"
)

var (
	home   = Address{Street: "1 Main St", City: "Seoul", Zip: "04524", Country: "KR"}
	office = Address{Street: "9 Harbor Rd", City: "Busan", Zip: "48058", Country: "KR"}
)

func TestLabelUsesTheShippingAddress(t *testing.T) {
	got := LabelLines(NewOrder("o-1", NewCustomer("Kim", home, office)))
	if want := []string{"Kim", "1 Main St", "04524 Seoul"}; !slices.Equal(got, want) {
		t.Fatalf("LabelLines = %q, want %q", got, want)
	}
}

func TestInvoiceUsesTheBillingAddress(t *testing.T) {
	got := InvoiceHeader(NewOrder("o-1", NewCustomer("Kim", home, office)))
	if want := "Kim, 9 Harbor Rd, Busan, KR"; got != want {
		t.Fatalf("InvoiceHeader = %q, want %q", got, want)
	}
}

// TestNoCallOnACallResult parses this package and fails on any x.A().B(): a method called on
// what another call returned.
func TestNoCallOnACallResult(t *testing.T) {
	file, err := parser.ParseFile(token.NewFileSet(), "order.go", nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	ast.Inspect(file, func(n ast.Node) bool {
		if call, ok := n.(*ast.CallExpr); ok {
			if sel, ok := call.Fun.(*ast.SelectorExpr); ok {
				if _, chained := sel.X.(*ast.CallExpr); chained {
					t.Errorf("chained call to %s", sel.Sel.Name)
				}
			}
		}
		return true
	})
}
