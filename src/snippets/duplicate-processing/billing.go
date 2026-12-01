// Package duplicateprocessing shows where a Kafka billing consumer charges an order twice and
// the two guards it needs: a poll budget that fits max.poll.interval.ms, and an idempotency key
// derived from the order so a replayed record moves money once.
//
// Kafka 4.1 consumer configs: https://kafka.apache.org/41/configuration/consumer-configs/
package duplicateprocessing

import "fmt"

// PollBudget holds the numbers that decide whether one poll's records finish in time.
type PollBudget struct {
	MaxPollRecords    int // max.poll.records (default 500)
	SlowestRecordMs   int // the slowest a single record can take, e.g. the payment timeout
	MaxPollIntervalMs int // max.poll.interval.ms (default 300000)
}

// Fits reports whether a full batch of slowest-case records ends before the poll deadline.
// When it doesn't, the consumer leaves the group mid-batch, another member re-reads the batch
// from the last committed offset, and commitSync fails with CommitFailedException.
func (b PollBudget) Fits() bool {
	return b.MaxPollRecords*b.SlowestRecordMs < b.MaxPollIntervalMs
}

// MaxRecordsThatFit returns the largest max.poll.records that fits (at least 1).
func MaxRecordsThatFit(slowestRecordMs, maxPollIntervalMs int) int {
	n := (maxPollIntervalMs+slowestRecordMs-1)/slowestRecordMs - 1
	if n < 1 {
		return 1
	}
	return n
}

// IdempotencyKeyFor derives the charge's key from the order id (the record key), so a
// redelivered record, a retried call and a re-published outbox row all share it.
func IdempotencyKeyFor(orderID string) string {
	return fmt.Sprintf("charge:%s", orderID)
}

// Outcome of one charge request.
type Outcome string

const (
	Charged  Outcome = "charged"  // money moved
	Replayed Outcome = "replayed" // key seen before: first result returned, nothing moved
)

// ChargeLedger stands for the payment provider's side of the idempotency key.
type ChargeLedger struct {
	keys     map[string]bool
	perOrder map[string]int
}

// NewChargeLedger returns an empty ledger.
func NewChargeLedger() *ChargeLedger {
	return &ChargeLedger{keys: map[string]bool{}, perOrder: map[string]int{}}
}

// Charge applies one request. An empty key means the caller sent none: every request moves money.
func (l *ChargeLedger) Charge(orderID, idempotencyKey string) Outcome {
	if idempotencyKey != "" {
		if l.keys[idempotencyKey] {
			return Replayed
		}
		l.keys[idempotencyKey] = true
	}
	l.perOrder[orderID]++
	return Charged
}

// TimesCharged returns how often money moved for the order.
func (l *ChargeLedger) TimesCharged(orderID string) int { return l.perOrder[orderID] }

// DuplicateCharges sums the charges beyond the first over all orders.
func (l *ChargeLedger) DuplicateCharges() int {
	extra := 0
	for _, times := range l.perOrder {
		if times > 1 {
			extra += times - 1
		}
	}
	return extra
}
