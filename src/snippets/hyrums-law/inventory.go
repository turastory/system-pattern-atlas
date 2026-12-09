// Package hyrumslaw is a library written with Hyrum's law in mind: every behaviour a caller can
// observe is either promised in the doc comment and pinned by a test, or made unpredictable so
// nobody comes to rely on it.
//   - Errors: callers get the id from a NotFoundError with errors.As; the message is for people.
//   - Search: ties in price are ordered by id, and that order is part of the contract.
//   - Search returns an empty, non-nil slice when nothing matches, so JSON encodes it as [].
//   - Tags: the order is not promised, and Tags shuffles it on every call so no caller can come
//     to depend on one order, as Go 1 did for map iteration.
package hyrumslaw

import (
	"errors"
	"fmt"
	"math/rand/v2"
	"slices"
	"strings"
)

// ErrNotFound is matched with errors.Is.
var ErrNotFound = errors.New("not found")

// NotFoundError carries the id that was not found. Read it with errors.As, not from Error().
type NotFoundError struct{ ID int }

func (e *NotFoundError) Error() string { return fmt.Sprintf("inventory: item %d: not found", e.ID) }
func (e *NotFoundError) Unwrap() error { return ErrNotFound }

type Item struct {
	ID    int    `json:"id"`
	Name  string `json:"name"`
	Price int    `json:"price"`
}

type Store struct {
	items   []Item
	tags    map[int][]string
	shuffle func(n int, swap func(i, j int))
}

// New returns an empty store. Tags shuffles with math/rand/v2.
func New() *Store {
	return &Store{tags: map[int][]string{}, shuffle: rand.Shuffle}
}

func (s *Store) Add(it Item, tags ...string) {
	s.items = append(s.items, it)
	s.tags[it.ID] = append(s.tags[it.ID], tags...)
}

// Get returns the item, or a *NotFoundError (which wraps ErrNotFound).
func (s *Store) Get(id int) (Item, error) {
	for _, it := range s.items {
		if it.ID == id {
			return it, nil
		}
	}
	return Item{}, &NotFoundError{ID: id}
}

// Search returns the items whose name contains q, by ascending price and then ascending id.
// It returns an empty, non-nil slice when nothing matches.
func (s *Store) Search(q string) []Item {
	out := []Item{}
	for _, it := range s.items {
		if strings.Contains(it.Name, q) {
			out = append(out, it)
		}
	}
	slices.SortFunc(out, func(a, b Item) int {
		if a.Price != b.Price {
			return a.Price - b.Price
		}
		return a.ID - b.ID
	})
	return out
}

// Tags returns the item's tags in no promised order; the order changes from call to call.
func (s *Store) Tags(id int) []string {
	out := slices.Clone(s.tags[id])
	s.shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	return out
}
