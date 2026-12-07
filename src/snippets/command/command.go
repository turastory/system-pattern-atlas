// Package command turns catalog requests into objects. A command keeps its arguments and the
// state it needs to undo itself; the catalog it runs on is passed in, so the same command can go
// through an undo history or be written to a job queue as JSON and run by a worker.
package command

import (
	"encoding/json"
	"errors"
	"fmt"
)

var ErrUnknownSKU = errors.New("unknown sku")

// Catalog is the receiver: it knows how to change prices and stock.
type Catalog struct {
	Prices map[string]int64
	Stock  map[string]int
}

func NewCatalog() *Catalog { return &Catalog{Prices: map[string]int64{}, Stock: map[string]int{}} }

func (c *Catalog) SetPrice(sku string, cents int64) error {
	if _, ok := c.Prices[sku]; !ok {
		return ErrUnknownSKU
	}
	c.Prices[sku] = cents
	return nil
}

func (c *Catalog) AdjustStock(sku string, delta int) error {
	if _, ok := c.Stock[sku]; !ok {
		return ErrUnknownSKU
	}
	c.Stock[sku] += delta
	return nil
}

type Command interface {
	// Type is the name written into queued messages.
	Type() string
	Execute(cat *Catalog) error
	Undo(cat *Catalog) error
}

type SetPrice struct {
	SKU   string `json:"sku"`
	Cents int64  `json:"cents"`
	old   int64
}

func (c *SetPrice) Type() string { return "set-price" }

func (c *SetPrice) Execute(cat *Catalog) error {
	old := cat.Prices[c.SKU]
	if err := cat.SetPrice(c.SKU, c.Cents); err != nil {
		return err
	}
	c.old = old
	return nil
}

func (c *SetPrice) Undo(cat *Catalog) error { return cat.SetPrice(c.SKU, c.old) }

type AdjustStock struct {
	SKU   string `json:"sku"`
	Delta int    `json:"delta"`
}

func (c *AdjustStock) Type() string { return "adjust-stock" }

func (c *AdjustStock) Execute(cat *Catalog) error { return cat.AdjustStock(c.SKU, c.Delta) }

func (c *AdjustStock) Undo(cat *Catalog) error { return cat.AdjustStock(c.SKU, -c.Delta) }

// History keeps executed commands. Undo walks it backwards, Redo forwards.
type History struct {
	cat    *Catalog
	done   []Command
	undone []Command
}

func NewHistory(cat *Catalog) *History { return &History{cat: cat} }

func (h *History) Do(c Command) error {
	if err := c.Execute(h.cat); err != nil {
		return err
	}
	h.done = append(h.done, c)
	h.undone = nil
	return nil
}

func (h *History) Undo() (bool, error) {
	if len(h.done) == 0 {
		return false, nil
	}
	c := h.done[len(h.done)-1]
	if err := c.Undo(h.cat); err != nil {
		return false, err
	}
	h.done = h.done[:len(h.done)-1]
	h.undone = append(h.undone, c)
	return true, nil
}

func (h *History) Redo() (bool, error) {
	if len(h.undone) == 0 {
		return false, nil
	}
	c := h.undone[len(h.undone)-1]
	if err := c.Execute(h.cat); err != nil {
		return false, err
	}
	h.undone = h.undone[:len(h.undone)-1]
	h.done = append(h.done, c)
	return true, nil
}

// registry maps a type name to an empty command. Adding a command adds one line here.
var registry = map[string]func() Command{
	"set-price":    func() Command { return &SetPrice{} },
	"adjust-stock": func() Command { return &AdjustStock{} },
}

// Message is a queued command: its type, an id the worker uses to skip a redelivery, and its
// arguments. A field holding a function makes json.Marshal fail with *json.UnsupportedTypeError.
type Message struct {
	Type string          `json:"type"`
	ID   string          `json:"id"`
	Args json.RawMessage `json:"args"`
}

func Encode(id string, c Command) ([]byte, error) {
	args, err := json.Marshal(c)
	if err != nil {
		return nil, err
	}
	return json.Marshal(Message{Type: c.Type(), ID: id, Args: args})
}

func Decode(raw []byte) (string, Command, error) {
	var m Message
	if err := json.Unmarshal(raw, &m); err != nil {
		return "", nil, err
	}
	build, ok := registry[m.Type]
	if !ok {
		return "", nil, fmt.Errorf("unknown command %q", m.Type)
	}
	c := build()
	if err := json.Unmarshal(m.Args, c); err != nil {
		return "", nil, err
	}
	return m.ID, c, nil
}

// Worker runs queued messages. It records the ids it executed and skips a message it already
// ran, so a broker's redelivery after a lost acknowledgement doesn't apply a change twice.
type Worker struct {
	Cat      *Catalog
	Executed int
	seen     map[string]bool
}

func (w *Worker) Handle(raw []byte) error {
	id, c, err := Decode(raw)
	if err != nil {
		return err
	}
	if w.seen[id] {
		return nil
	}
	if err := c.Execute(w.Cat); err != nil {
		return err
	}
	if w.seen == nil {
		w.seen = map[string]bool{}
	}
	w.seen[id] = true
	w.Executed++
	return nil
}

// Retry hands a message to the worker up to maxAttempts times and returns the last error, so the
// caller can move a message that never succeeds to a dead-letter queue.
func Retry(w *Worker, raw []byte, maxAttempts int) (attempts int, err error) {
	for attempts = 1; attempts <= maxAttempts; attempts++ {
		if err = w.Handle(raw); err == nil {
			return attempts, nil
		}
	}
	return maxAttempts, err
}
