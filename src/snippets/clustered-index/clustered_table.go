// Package clusteredindex models where a table's rows live and which pages a lookup reads, in two
// storage layouts:
//
//   - HeapTable (PostgreSQL): rows go to the end of the heap in insert order, and the primary key
//     index points at each row's heap page. Cluster rewrites the heap once in an index's order.
//   - ClusteredTable (MySQL InnoDB): the primary key B-tree is the table. Its leaf pages hold whole
//     rows sorted by ID, and a secondary index entry holds (Customer, ID), so a row found through
//     it is looked up again in the primary key tree.
//
// Pages hold a fixed number of rows instead of bytes, and each tree is two levels: one root page,
// then the leaves. A full leaf splits in half, except when the new ID goes past the end of the
// last leaf: then a new leaf starts with it and the full one stays full.
package clusteredindex

import "sort"

// Row is one table row.
type Row struct {
	ID       int
	Customer string
}

// Structure names what a page belongs to.
type Structure string

const (
	PKIndex     Structure = "pk-index"
	Heap        Structure = "heap"
	PrimaryRoot Structure = "primary-root"
	PrimaryLeaf Structure = "primary-leaf"
	Secondary   Structure = "secondary"
)

// PageRead is one page read: the structure, the page in it, and the rows taken from it.
type PageRead struct {
	Structure Structure
	Page      int
	IDs       []int
}

// HeapTable is PostgreSQL's layout: a heap in insert order and a primary key index beside it.
type HeapTable struct {
	RowsPerPage int
	pages       [][]Row
}

// Insert appends to the last heap page, or starts a new one when it is full.
func (t *HeapTable) Insert(row Row) {
	if n := len(t.pages); n > 0 && len(t.pages[n-1]) < t.RowsPerPage {
		t.pages[n-1] = append(t.pages[n-1], row)
		return
	}
	t.pages = append(t.pages, []Row{row})
}

// Pages returns the heap pages.
func (t *HeapTable) Pages() [][]Row { return t.pages }

// PageOf returns the heap page that holds id, or -1.
func (t *HeapTable) PageOf(id int) int {
	for i, page := range t.pages {
		for _, row := range page {
			if row.ID == id {
				return i
			}
		}
	}
	return -1
}

// RangeByID is an Index Scan on the primary key: the index page, then each row's heap page.
func (t *HeapTable) RangeByID(from, to int) []PageRead {
	var ids []int
	for _, page := range t.pages {
		for _, row := range page {
			if row.ID >= from && row.ID <= to {
				ids = append(ids, row.ID)
			}
		}
	}
	sort.Ints(ids)
	reads := []PageRead{{Structure: PKIndex, Page: 0, IDs: ids}}
	for _, id := range ids {
		reads = append(reads, PageRead{Structure: Heap, Page: t.PageOf(id), IDs: []int{id}})
	}
	return reads
}

// Cluster rewrites the heap once, sorted by less. Rows inserted later go to the end again.
func (t *HeapTable) Cluster(less func(a, b Row) bool) {
	var rows []Row
	for _, page := range t.pages {
		rows = append(rows, page...)
	}
	sort.SliceStable(rows, func(i, j int) bool { return less(rows[i], rows[j]) })
	t.pages = nil
	for _, row := range rows {
		t.Insert(row)
	}
}

// ClusteredTable is InnoDB's layout: the rows live in the leaves of the primary key B-tree.
type ClusteredTable struct {
	RowsPerPage int
	leaves      [][]Row
	splits      int
}

// Insert puts the row into its leaf in ID order, splitting a full leaf.
func (t *ClusteredTable) Insert(row Row) {
	if len(t.leaves) == 0 {
		t.leaves = [][]Row{{row}}
		return
	}
	index := 0
	for i, leaf := range t.leaves {
		if leaf[0].ID <= row.ID {
			index = i
		}
	}
	leaf := t.leaves[index]
	position := len(leaf)
	for i, other := range leaf {
		if other.ID > row.ID {
			position = i
			break
		}
	}
	if len(leaf) < t.RowsPerPage {
		t.leaves[index] = insertAt(leaf, position, row)
		return
	}
	t.splits++
	if index == len(t.leaves)-1 && position == len(leaf) {
		t.leaves = append(t.leaves, []Row{row})
		return
	}
	full := insertAt(leaf, position, row)
	half := (len(full) + 1) / 2
	left := append([]Row(nil), full[:half]...)
	right := append([]Row(nil), full[half:]...)
	t.leaves = append(t.leaves[:index], append([][]Row{left, right}, t.leaves[index+1:]...)...)
}

func insertAt(rows []Row, at int, row Row) []Row {
	out := make([]Row, 0, len(rows)+1)
	out = append(out, rows[:at]...)
	out = append(out, row)
	return append(out, rows[at:]...)
}

// Leaves returns the primary key leaf pages.
func (t *ClusteredTable) Leaves() [][]Row { return t.leaves }

// Splits counts leaf splits, including a new leaf started at the right end.
func (t *ClusteredTable) Splits() int { return t.splits }

// LeafOf returns the leaf that holds id, or -1.
func (t *ClusteredTable) LeafOf(id int) int {
	for i, leaf := range t.leaves {
		for _, row := range leaf {
			if row.ID == id {
				return i
			}
		}
	}
	return -1
}

// BySecondary reads WHERE Customer = customer through the secondary index on Customer, whose
// entries are (Customer, ID). With idOnly the index answers alone; otherwise each ID is searched
// again from the primary key root down to its leaf.
func (t *ClusteredTable) BySecondary(customer string, idOnly bool) []PageRead {
	var ids []int
	for _, leaf := range t.leaves {
		for _, row := range leaf {
			if row.Customer == customer {
				ids = append(ids, row.ID)
			}
		}
	}
	reads := []PageRead{{Structure: Secondary, Page: 0, IDs: ids}}
	if idOnly {
		return reads
	}
	for _, id := range ids {
		reads = append(reads,
			PageRead{Structure: PrimaryRoot, Page: 0},
			PageRead{Structure: PrimaryLeaf, Page: t.LeafOf(id), IDs: []int{id}})
	}
	return reads
}
