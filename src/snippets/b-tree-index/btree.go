// Package btree is a B+Tree, the structure behind PostgreSQL btree indexes and InnoDB's
// non-spatial indexes: sorted keys in linked leaf pages, separator keys in inner pages, and one page read per
// level for a lookup. Keys are composite ([]int64), compared column by column, so a search can
// use any leftmost prefix of the indexed columns.
//
// Keys are assumed unique, as PostgreSQL makes them by adding the heap TID and InnoDB by adding
// the primary key. Pages hold a fixed number of keys instead of bytes. A split at the right end of the tree (a
// new largest key) leaves the old leaf Fillfactor percent full, as PostgreSQL does. Other splits
// halve it in this model; PostgreSQL aims for equal free space on both sides.
package btree

// Key is one value per indexed column, e.g. {customerID, createdAt}.
type Key []int64

// Compare compares the first n columns of a and b.
func Compare(a, b Key, n int) int {
	for i := 0; i < n && i < len(a) && i < len(b); i++ {
		switch {
		case a[i] < b[i]:
			return -1
		case a[i] > b[i]:
			return 1
		}
	}
	return 0
}

type page struct {
	id       int
	leaf     bool
	keys     []Key
	values   []string // leaves only
	children []int    // inner pages only: keys[i] is the smallest key under children[i+1]
	next     int      // leaves only, -1 at the right end
}

// Tree is a B+Tree with MaxKeys keys per page.
type Tree struct {
	MaxKeys    int
	Fillfactor int // percent, PostgreSQL's btree default is 90
	pages      []*page
	root       int
}

// New returns an empty tree. maxKeys must be at least 3.
func New(maxKeys, fillfactor int) *Tree {
	t := &Tree{MaxKeys: maxKeys, Fillfactor: fillfactor}
	t.root = t.newPage(true).id
	return t
}

func (t *Tree) newPage(leaf bool) *page {
	p := &page{id: len(t.pages), leaf: leaf, next: -1}
	t.pages = append(t.pages, p)
	return p
}

// Height is the number of levels; a lookup reads this many pages.
func (t *Tree) Height() int {
	h, p := 1, t.pages[t.root]
	for !p.leaf {
		p = t.pages[p.children[0]]
		h++
	}
	return h
}

// descend returns the root-to-leaf page ids for key. With last set, it goes right past keys
// equal to key (where an insert goes); otherwise to the leftmost leaf that can hold key.
func (t *Tree) descend(key Key, last bool) []int {
	path := []int{t.root}
	p := t.pages[t.root]
	for !p.leaf {
		child := 0
		for _, sep := range p.keys {
			c := Compare(key, sep, len(key))
			// A separator is the first key of its right child: a full key equal to it lives
			// there, a shorter prefix equal to it may also match keys to its left.
			if c > 0 || (c == 0 && (last || len(key) >= len(sep))) {
				child++
			} else {
				break
			}
		}
		p = t.pages[p.children[child]]
		path = append(path, p.id)
	}
	return path
}

// Insert adds key and reports how many pages split.
func (t *Tree) Insert(key Key, value string) (splits int) {
	path := t.descend(key, true)
	leaf := t.pages[path[len(path)-1]]
	at := len(leaf.keys)
	for i, k := range leaf.keys {
		if Compare(key, k, len(key)) < 0 {
			at = i
			break
		}
	}
	leaf.keys = insertAt(leaf.keys, at, key)
	leaf.values = insertAt(leaf.values, at, value)
	if len(leaf.keys) <= t.MaxKeys {
		return 0
	}
	sep, right := t.splitLeaf(leaf, leaf.next == -1 && at == len(leaf.keys)-1)
	splits++
	child := leaf
	for level := len(path) - 2; level >= 0; level-- {
		parent := t.pages[path[level]]
		i := indexOf(parent.children, child.id)
		parent.keys = insertAt(parent.keys, i, sep)
		parent.children = insertAt(parent.children, i+1, right.id)
		if len(parent.keys) <= t.MaxKeys {
			return splits
		}
		sep, right = t.splitInner(parent)
		splits++
		child = parent
	}
	root := t.newPage(false)
	root.keys = []Key{sep}
	root.children = []int{child.id, right.id}
	t.root = root.id
	return splits
}

func (t *Tree) splitLeaf(p *page, appended bool) (Key, *page) {
	keep := (len(p.keys) + 1) / 2
	if appended {
		keep = min(len(p.keys)-1, max(1, t.MaxKeys*t.Fillfactor/100))
	}
	r := t.newPage(true)
	r.keys = append([]Key(nil), p.keys[keep:]...)
	r.values = append([]string(nil), p.values[keep:]...)
	p.keys, p.values = p.keys[:keep], p.values[:keep]
	r.next, p.next = p.next, r.id
	return r.keys[0], r
}

func (t *Tree) splitInner(p *page) (Key, *page) {
	mid := len(p.keys) / 2
	sep := p.keys[mid]
	r := t.newPage(false)
	r.keys = append([]Key(nil), p.keys[mid+1:]...)
	r.children = append([]int(nil), p.children[mid+1:]...)
	p.keys, p.children = p.keys[:mid], p.children[:mid+1]
	return sep, r
}

// Entry is a key and its value.
type Entry struct {
	Key   Key
	Value string
}

// Prefix returns the entries whose key starts with prefix, in key order, and the ids of the
// pages it read: the descent, then each leaf.
func (t *Tree) Prefix(prefix Key) (entries []Entry, pagesRead []int) {
	pagesRead = t.descend(prefix, false)
	p := t.pages[pagesRead[len(pagesRead)-1]]
	for {
		for i, k := range p.keys {
			switch Compare(k, prefix, len(prefix)) {
			case -1:
				continue
			case 1:
				return entries, pagesRead
			}
			entries = append(entries, Entry{k, p.values[i]})
		}
		// The next leaf starts at or after this leaf's upper bound (PostgreSQL's high key).
		if p.next == -1 || Compare(t.pages[p.next].keys[0], prefix, len(prefix)) > 0 {
			return entries, pagesRead
		}
		p = t.pages[p.next]
		pagesRead = append(pagesRead, p.id)
	}
}

// Leaves returns the number of leaf pages and the keys they hold.
func (t *Tree) Leaves() (pages, keys int) {
	p := t.pages[t.root]
	for !p.leaf {
		p = t.pages[p.children[0]]
	}
	for {
		pages++
		keys += len(p.keys)
		if p.next == -1 {
			return pages, keys
		}
		p = t.pages[p.next]
	}
}

func insertAt[T any](s []T, i int, v T) []T {
	s = append(s, v)
	copy(s[i+1:], s[i:])
	s[i] = v
	return s
}

func indexOf(s []int, v int) int {
	for i, x := range s {
		if x == v {
			return i
		}
	}
	return -1
}
