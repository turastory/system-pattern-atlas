// Package composite keeps a cart as a composite: products, gift cards and bundles all implement
// Item, so code that totals a cart never switches on what it holds. A new leaf kind is one new
// type; if it misses a method, the compiler names it where the leaf goes into a bundle. Only
// Bundle has Add, so adding to a product does not compile.
package composite

// Item is every node of the cart tree, leaf or bundle.
type Item interface {
	Price() int
	Weight() int
	Count() int
}

// Product is a leaf: one item with a price in won and a weight in grams.
type Product struct {
	Name  string
	Won   int
	Grams int
}

func (p Product) Price() int  { return p.Won }
func (p Product) Weight() int { return p.Grams }
func (p Product) Count() int  { return 1 }

// GiftCard is a leaf with a face value and no weight.
type GiftCard struct {
	Name   string
	Amount int
}

func (g GiftCard) Price() int  { return g.Amount }
func (g GiftCard) Weight() int { return 0 }
func (g GiftCard) Count() int  { return 1 }

// Bundle holds items, leaves or other bundles, and takes OffPercent off their total price.
type Bundle struct {
	Name       string
	OffPercent int
	items      []Item
}

// Add appends items and returns the bundle for chaining.
func (b *Bundle) Add(items ...Item) *Bundle {
	b.items = append(b.items, items...)
	return b
}

func (b *Bundle) Price() int {
	total := 0
	for _, item := range b.items {
		total += item.Price()
	}
	return total * (100 - b.OffPercent) / 100
}

func (b *Bundle) Weight() int {
	total := 0
	for _, item := range b.items {
		total += item.Weight()
	}
	return total
}

func (b *Bundle) Count() int {
	total := 0
	for _, item := range b.items {
		total += item.Count()
	}
	return total
}

// Compile-time checks: each kind is an Item.
var (
	_ Item = Product{}
	_ Item = GiftCard{}
	_ Item = (*Bundle)(nil)
)
