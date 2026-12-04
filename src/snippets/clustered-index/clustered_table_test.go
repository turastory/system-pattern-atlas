package clusteredindex

import (
	"reflect"
	"testing"
)

var insertOrder = []int{5, 9, 2, 11, 7, 1, 12, 4, 8, 3, 10, 6}

func customerOf(id int) string { return string("ABC"[(id-1)%3]) }

func ids(pages [][]Row) [][]int {
	out := make([][]int, len(pages))
	for i, page := range pages {
		for _, row := range page {
			out[i] = append(out[i], row.ID)
		}
	}
	return out
}

func TestHeapKeepsInsertOrderAndRangeReadsScatteredPages(t *testing.T) {
	heap := &HeapTable{RowsPerPage: 4}
	for _, id := range insertOrder {
		heap.Insert(Row{ID: id, Customer: customerOf(id)})
	}
	if got := ids(heap.Pages()); !reflect.DeepEqual(got, [][]int{{5, 9, 2, 11}, {7, 1, 12, 4}, {8, 3, 10, 6}}) {
		t.Fatalf("heap pages %v", got)
	}
	var pages []int
	for _, read := range heap.RangeByID(5, 7)[1:] {
		pages = append(pages, read.Page)
	}
	if !reflect.DeepEqual(pages, []int{0, 2, 1}) {
		t.Fatalf("heap pages read %v", pages)
	}
}

func TestClusterSortsOnceAndLaterRowsGoToTheEnd(t *testing.T) {
	heap := &HeapTable{RowsPerPage: 4}
	for _, id := range insertOrder {
		heap.Insert(Row{ID: id, Customer: customerOf(id)})
	}
	heap.Cluster(func(a, b Row) bool { return a.Customer < b.Customer || (a.Customer == b.Customer && a.ID < b.ID) })
	if got := ids(heap.Pages())[1]; !reflect.DeepEqual(got, []int{2, 5, 8, 11}) {
		t.Fatalf("customer B page %v", got)
	}
	heap.Insert(Row{ID: 14, Customer: customerOf(14)})
	if heap.PageOf(14) != 3 {
		t.Fatalf("new B row on page %d, want 3", heap.PageOf(14))
	}
}

func TestClusteredRangeReadsOneLeafAndSecondaryLooksUpAgain(t *testing.T) {
	table := &ClusteredTable{RowsPerPage: 4}
	for _, id := range insertOrder {
		table.Insert(Row{ID: id, Customer: customerOf(id)})
	}
	if got := ids(table.Leaves()); !reflect.DeepEqual(got, [][]int{{1, 2, 3, 4}, {5, 6, 7, 8}, {9, 10, 11, 12}}) {
		t.Fatalf("leaves %v", got)
	}
	if n := len(table.BySecondary("B", true)); n != 1 {
		t.Fatalf("id-only reads %d, want 1", n)
	}
	if n := len(table.BySecondary("B", false)); n != 9 {
		t.Fatalf("lookup reads %d, want 9", n)
	}
}

func TestScrambledKeysSplitLeavesHalfEmpty(t *testing.T) {
	table := &ClusteredTable{RowsPerPage: 4}
	for _, id := range []int{8, 3, 11, 6, 1, 10, 4, 12, 2, 7, 9, 5} {
		table.Insert(Row{ID: id, Customer: customerOf(id)})
	}
	if got := ids(table.Leaves()); !reflect.DeepEqual(got, [][]int{{1, 2, 3}, {4, 5, 6, 7}, {8, 9, 10}, {11, 12}}) {
		t.Fatalf("leaves %v", got)
	}
	if table.Splits() != 3 {
		t.Fatalf("splits %d, want 3", table.Splits())
	}
}
