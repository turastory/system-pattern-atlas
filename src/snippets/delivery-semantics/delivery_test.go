package delivery

import (
	"context"
	"errors"
	"reflect"
	"testing"
)

var input = []InputRecord{{0, "o-1"}, {1, "o-2"}}

type group struct{ committed int64 }

type fakeConsumer struct {
	g        *group
	position int64
}

func newConsumer(g *group) *fakeConsumer { return &fakeConsumer{g: g, position: g.committed} }

func (c *fakeConsumer) Poll(context.Context) (InputRecord, bool, error) {
	if c.position >= int64(len(input)) {
		return InputRecord{}, false, nil
	}
	rec := input[c.position]
	c.position++
	return rec, true, nil
}

func (c *fakeConsumer) CommitSync(_ context.Context, next int64) error {
	c.g.committed = next
	return nil
}

var errKilled = errors.New("process killed")

func drain(t *testing.T, step func() (bool, error)) {
	t.Helper()
	for {
		more, err := step()
		if err != nil {
			t.Fatal(err)
		}
		if !more {
			return
		}
	}
}

func TestAtMostOnceLosesTheRecordWhenProcessingFailsAfterTheCommit(t *testing.T) {
	ctx := context.Background()
	g := &group{}
	var done []string
	_, err := ProcessAtMostOnce(ctx, newConsumer(g), func(context.Context, InputRecord) error { return errKilled })
	if !errors.Is(err, errKilled) {
		t.Fatalf("err = %v", err)
	}
	c := newConsumer(g)
	drain(t, func() (bool, error) {
		return ProcessAtMostOnce(ctx, c, func(_ context.Context, r InputRecord) error {
			done = append(done, r.Value)
			return nil
		})
	})
	if !reflect.DeepEqual(done, []string{"o-2"}) {
		t.Fatalf("done = %v", done)
	}
}

func TestAtLeastOnceRepeatsTheRecordWhenTheCommitNeverHappened(t *testing.T) {
	ctx := context.Background()
	g := &group{}
	var done []string
	record := func(_ context.Context, r InputRecord) error {
		done = append(done, r.Value)
		return nil
	}
	_, _ = ProcessAtLeastOnce(ctx, newConsumer(g), func(ctx context.Context, r InputRecord) error {
		_ = record(ctx, r)
		return errKilled // dies before CommitSync
	})
	c := newConsumer(g)
	drain(t, func() (bool, error) { return ProcessAtLeastOnce(ctx, c, record) })
	if !reflect.DeepEqual(done, []string{"o-1", "o-1", "o-2"}) {
		t.Fatalf("done = %v", done)
	}
}

type fakeProducer struct {
	out     *PartitionLog
	g       *group
	n       int
	open    string
	offsets int64
}

func (p *fakeProducer) BeginTransaction() error {
	p.n++
	p.open = "t-" + string(rune('0'+p.n))
	p.offsets = -1
	return nil
}

func (p *fakeProducer) Send(_ context.Context, v string) error {
	_, err := p.out.Append(v, nil, p.open)
	return err
}

func (p *fakeProducer) SendOffsetsToTransaction(_ context.Context, next int64) error {
	p.offsets = next
	return nil
}

func (p *fakeProducer) CommitTransaction(context.Context) error {
	p.out.EndTransaction(p.open, Committed)
	if p.offsets >= 0 {
		p.g.committed = p.offsets
	}
	p.open = ""
	return nil
}

func (p *fakeProducer) AbortTransaction(context.Context) error {
	p.out.EndTransaction(p.open, Aborted)
	p.open = ""
	return nil
}

func values(records []LogRecord) []string {
	var out []string
	for _, r := range records {
		out = append(out, r.Value)
	}
	return out
}

func TestExactlyOnceInKafkaKeepsOneVisibleOutputButRepeatsTheEmail(t *testing.T) {
	ctx := context.Background()
	g := &group{}
	out := NewPartitionLog()
	p := &fakeProducer{out: out, g: g}
	var emails []string
	fail := true
	handle := func(_ context.Context, r InputRecord, send func(string) error) error {
		if err := send("receipt " + r.Value); err != nil {
			return err
		}
		emails = append(emails, r.Value)
		if fail {
			fail = false
			return errKilled
		}
		return nil
	}
	if _, err := ProcessExactlyOnceInKafka(ctx, newConsumer(g), p, handle); !errors.Is(err, errKilled) {
		t.Fatalf("err = %v", err)
	}
	if g.committed != 0 {
		t.Fatalf("committed = %d, want 0", g.committed)
	}
	c := newConsumer(g)
	drain(t, func() (bool, error) { return ProcessExactlyOnceInKafka(ctx, c, p, handle) })

	if got := values(out.ReadCommitted()); !reflect.DeepEqual(got, []string{"receipt o-1", "receipt o-2"}) {
		t.Fatalf("read_committed = %v", got)
	}
	if got := len(out.ReadUncommitted()); got != 3 {
		t.Fatalf("read_uncommitted has %d records, want 3", got)
	}
	if !reflect.DeepEqual(emails, []string{"o-1", "o-1", "o-2"}) {
		t.Fatalf("emails = %v", emails)
	}
}

func TestIdempotentAppendDropsResends(t *testing.T) {
	l := NewPartitionLog()
	for i, want := range []bool{false, true} {
		dup, err := l.Append("p-1", &ProducerBatch{ProducerID: 7, Sequence: 0}, "")
		if err != nil || dup != want {
			t.Fatalf("send %d: dup = %v, err = %v", i, dup, err)
		}
	}
	if _, err := l.Append("p-3", &ProducerBatch{ProducerID: 7, Sequence: 2}, ""); !errors.Is(err, ErrOutOfOrderSequence) {
		t.Fatalf("gap: err = %v", err)
	}
	if got := len(l.ReadUncommitted()); got != 1 {
		t.Fatalf("log has %d records, want 1", got)
	}
	// Without idempotence every resend is written.
	plain := NewPartitionLog()
	_, _ = plain.Append("p-1", nil, "")
	_, _ = plain.Append("p-1", nil, "")
	if got := len(plain.ReadUncommitted()); got != 2 {
		t.Fatalf("plain log has %d records, want 2", got)
	}
}

func TestReadCommittedStopsAtAnOpenTransaction(t *testing.T) {
	l := NewPartitionLog()
	_, _ = l.Append("before", nil, "")
	_, _ = l.Append("in-txn", nil, "t-1")
	_, _ = l.Append("after", nil, "")
	if got := values(l.ReadCommitted()); !reflect.DeepEqual(got, []string{"before"}) {
		t.Fatalf("open: %v", got)
	}
	l.EndTransaction("t-1", Aborted)
	l.EndTransaction("t-1", Committed)
	if got := values(l.ReadCommitted()); !reflect.DeepEqual(got, []string{"before", "after"}) {
		t.Fatalf("aborted: %v", got)
	}
}
