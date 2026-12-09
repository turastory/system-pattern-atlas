package hyrumslaw

import (
	"encoding/json"
	"errors"
	"slices"
	"testing"
)

func fixture() *Store {
	s := New()
	s.Add(Item{2, "coffee mug", 9}, "kitchen")
	s.Add(Item{1, "tea mug", 9}, "kitchen", "gift", "ceramic")
	s.Add(Item{3, "travel mug", 14}, "outdoor")
	return s
}

func TestCallersReadTheIDWithoutParsingTheMessage(t *testing.T) {
	_, err := fixture().Get(7)
	var nf *NotFoundError
	if !errors.Is(err, ErrNotFound) || !errors.As(err, &nf) || nf.ID != 7 {
		t.Fatalf("Get(7) = %v", err)
	}
}

func TestSearchOrdersTiesByID(t *testing.T) {
	got := fixture().Search("mug")
	ids := []int{got[0].ID, got[1].ID, got[2].ID}
	if !slices.Equal(ids, []int{1, 2, 3}) {
		t.Errorf("ids = %v, want ties by id", ids)
	}
}

func TestSearchEncodesNoMatchAsAnEmptyArray(t *testing.T) {
	b, _ := json.Marshal(fixture().Search("lamp"))
	if string(b) != "[]" {
		t.Errorf("body = %s", b)
	}
}

func TestTagsOrderIsNotStable(t *testing.T) {
	s := fixture()
	seen := map[string]bool{}
	for range 200 {
		tags := s.Tags(1)
		seen[tags[0]] = true
		slices.Sort(tags)
		if !slices.Equal(tags, []string{"ceramic", "gift", "kitchen"}) {
			t.Fatalf("tags = %v", tags)
		}
	}
	if len(seen) < 2 {
		t.Errorf("first tag never changed in 200 calls: %v", seen)
	}
}
