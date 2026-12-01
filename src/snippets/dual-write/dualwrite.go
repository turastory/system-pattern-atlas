// Package dualwrite shows the dual-write antipattern (database row, then search index, with no
// shared transaction), a narrower fix that versions the index write, and the fix that indexes
// from the database's change log instead. The same rules as dualWrite.ts in this folder.
//
// The index follows Elasticsearch's version_type=external rule: a write is applied only when its
// version is strictly higher than the stored one, or no document exists.
package dualwrite

import (
	"context"
	"errors"
)

type ProductDoc struct {
	ID    int64
	Price int
}

// ProductDatabase runs UPDATE products SET price = $2, version = version + 1 WHERE id = $1
// RETURNING version in its own transaction and returns the new version after COMMIT.
type ProductDatabase interface {
	UpdatePrice(ctx context.Context, id int64, price int) (version int64, err error)
}

// ErrVersionConflict is what the index returns for a version that is not higher than the stored
// one (HTTP 409 version_conflict_engine_exception in Elasticsearch).
var ErrVersionConflict = errors.New("version conflict")

// Unversioned marks a write without an external version.
const Unversioned int64 = -1

// SearchIndex writes documents. externalVersion is Unversioned or a version of 0 or more.
type SearchIndex interface {
	Put(ctx context.Context, doc ProductDoc, externalVersion int64) error
	Delete(ctx context.Context, id int64, externalVersion int64) error
}

// UpdatePriceDualWrite is the antipattern. A crash between the two writes leaves the index behind
// with nothing to say a write is owed, and two concurrent calls can reach the index in the
// opposite order to their commits, leaving the older price in the index for good.
func UpdatePriceDualWrite(ctx context.Context, db ProductDatabase, index SearchIndex, id int64, price int) error {
	if _, err := db.UpdatePrice(ctx, id, price); err != nil {
		return err
	}
	// A crash here loses the index update.
	return index.Put(ctx, ProductDoc{ID: id, Price: price}, Unversioned)
}

// UpdatePriceVersioned sends the row version with the index write, so a late, older write is
// rejected. A crash between the writes still leaves the index behind.
func UpdatePriceVersioned(ctx context.Context, db ProductDatabase, index SearchIndex, id int64, price int) error {
	version, err := db.UpdatePrice(ctx, id, price)
	if err != nil {
		return err
	}
	err = index.Put(ctx, ProductDoc{ID: id, Price: price}, version)
	if errors.Is(err, ErrVersionConflict) {
		return nil // a newer version is already indexed
	}
	return err
}

// ChangeRecord is one record of the CDC topic after ExtractNewRecordState and ExtractField$Key:
// Key is the row id, Value the row after the change (nil for a delete tombstone), Offset the
// Kafka offset, which grows per key because one key stays in one partition.
type ChangeRecord struct {
	Key    int64
	Value  *ProductDoc
	Offset int64
}

// ApplyChangeRecord does what the Elasticsearch sink connector does with key.ignore=false and
// behavior.on.null.values=delete: the key is the document id and the Kafka offset is the external
// version. A conflict is a redelivered or out-of-order record and is skipped.
func ApplyChangeRecord(ctx context.Context, index SearchIndex, record ChangeRecord) error {
	var err error
	if record.Value == nil {
		err = index.Delete(ctx, record.Key, record.Offset)
	} else {
		err = index.Put(ctx, *record.Value, record.Offset)
	}
	if errors.Is(err, ErrVersionConflict) {
		return nil
	}
	return err
}

// AcceptsExternalVersion is Elasticsearch's version_type=external rule. hasStored is false when
// there is no document (and no version kept from a delete).
func AcceptsExternalVersion(stored int64, hasStored bool, incoming int64) bool {
	return !hasStored || incoming > stored
}

type stored struct {
	doc        *ProductDoc
	version    int64
	hasVersion bool
}

// MemoryIndex is an index with the external-version rule. A versioned delete keeps the version,
// so an older write that arrives later can't bring the document back.
type MemoryIndex struct {
	docs map[int64]stored
}

func NewMemoryIndex() *MemoryIndex { return &MemoryIndex{docs: map[int64]stored{}} }

// Get returns the document (nil when absent or deleted) and its stored version (Unversioned
// when none).
func (m *MemoryIndex) Get(id int64) (*ProductDoc, int64) {
	s := m.docs[id]
	if !s.hasVersion {
		return s.doc, Unversioned
	}
	return s.doc, s.version
}

func (m *MemoryIndex) Put(_ context.Context, doc ProductDoc, externalVersion int64) error {
	return m.write(doc.ID, &doc, externalVersion)
}

func (m *MemoryIndex) Delete(_ context.Context, id int64, externalVersion int64) error {
	return m.write(id, nil, externalVersion)
}

func (m *MemoryIndex) write(id int64, doc *ProductDoc, externalVersion int64) error {
	current := m.docs[id]
	if externalVersion == Unversioned {
		m.docs[id] = stored{doc: doc, version: current.version, hasVersion: current.hasVersion}
		return nil
	}
	if !AcceptsExternalVersion(current.version, current.hasVersion, externalVersion) {
		return ErrVersionConflict
	}
	m.docs[id] = stored{doc: doc, version: externalVersion, hasVersion: true}
	return nil
}
