package composite

import "testing"

func cart() *Bundle {
	desk := (&Bundle{Name: "desk set", OffPercent: 10}).Add(
		Product{Name: "lamp", Won: 30000, Grams: 1200},
		Product{Name: "mat", Won: 20000, Grams: 800},
	)
	return (&Bundle{Name: "home office"}).Add(desk,
		Product{Name: "chair", Won: 150000, Grams: 9000},
		GiftCard{Name: "gift card", Amount: 50000},
	)
}

func TestCart(t *testing.T) {
	home := cart()
	if got := home.Price(); got != 245000 {
		t.Errorf("price: got %d, want 245000", got)
	}
	if got := home.Weight(); got != 11000 {
		t.Errorf("weight: got %d, want 11000", got)
	}
	if got := home.Count(); got != 4 {
		t.Errorf("count: got %d, want 4", got)
	}
}

func TestLeafAndBundleAnswerTheSame(t *testing.T) {
	for _, item := range []Item{Product{Won: 1}, GiftCard{Amount: 1}, (&Bundle{}).Add(Product{Won: 1})} {
		if item.Count() != 1 || item.Price() != 1 {
			t.Errorf("%T: count %d price %d", item, item.Count(), item.Price())
		}
	}
}
