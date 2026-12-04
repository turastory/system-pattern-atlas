// Package partitioning computes where Kafka's Java producer puts a keyed record, and applies one
// key's events in order on the consumer side. The same rules as partitioner.ts in this folder.
//
// kafka-clients 4.1 (BuiltInPartitioner.partitionForKey) hashes the serialized key with murmur2
// and takes it modulo the partition count, so one key stays on one partition while the count
// stays the same. Go clients hash differently by default (Sarama uses FNV-1a, librdkafka-based
// clients CRC32), so a topic written from Go and Java needs the same partitioner on both sides.
package partitioning

import "fmt"

// Murmur2 is Kafka's Utils.murmur2.
func Murmur2(data []byte) int32 {
	const seed uint32 = 0x9747b28c
	const m uint32 = 0x5bd1e995
	length := len(data)
	h := seed ^ uint32(length)
	tail := length &^ 3
	for i := 0; i < tail; i += 4 {
		k := uint32(data[i]) | uint32(data[i+1])<<8 | uint32(data[i+2])<<16 | uint32(data[i+3])<<24
		k *= m
		k ^= k >> 24
		k *= m
		h *= m
		h ^= k
	}
	switch length % 4 {
	case 3:
		h ^= uint32(data[tail+2]) << 16
		fallthrough
	case 2:
		h ^= uint32(data[tail+1]) << 8
		fallthrough
	case 1:
		h ^= uint32(data[tail])
		h *= m
	}
	h ^= h >> 13
	h *= m
	h ^= h >> 15
	return int32(h)
}

// PartitionForKey is the partition the Java producer picks for a string key.
func PartitionForKey(key string, numPartitions int) (int, error) {
	if numPartitions < 1 {
		return 0, fmt.Errorf("numPartitions must be positive, got %d", numPartitions)
	}
	positive := int(uint32(Murmur2([]byte(key))) & 0x7fffffff)
	return positive % numPartitions, nil
}

type Verdict string

const (
	Apply     Verdict = "apply"
	Duplicate Verdict = "duplicate" // already applied: a redelivery
	Early     Verdict = "early"     // an earlier event of the key hasn't arrived yet
)

// Sequencer applies each key's events in seq order (1, 2, 3...).
type Sequencer struct{ applied map[string]int }

func NewSequencer() *Sequencer { return &Sequencer{applied: map[string]int{}} }

func (s *Sequencer) Admit(key string, seq int) Verdict {
	last := s.applied[key]
	switch {
	case seq <= last:
		return Duplicate
	case seq > last+1:
		return Early
	}
	s.applied[key] = seq
	return Apply
}
