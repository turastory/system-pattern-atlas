package captheorem

import "testing"

// run plays the same requests on a fresh cluster: one increment on each side before and during a
// partition that cuts replica 2 off, then a read on each side, then heal.
func run(mode Mode) (history []Op, final int) {
	c := New(3, mode)
	at := int64(0)
	inc := func(r int) {
		at++
		history = append(history, Op{Kind: Inc, Replica: r, Answered: c.Increment(r, at)})
	}
	get := func(r int) {
		v, ok := c.Read(r)
		history = append(history, Op{Kind: Get, Replica: r, Answered: ok, Value: v})
	}
	inc(0)
	c.Partition([]int{0, 1}, []int{2})
	inc(0)
	inc(2)
	get(1)
	get(2)
	c.Heal()
	v, _ := c.Read(0)
	return history, v
}

func TestCPMinorityDoesNotAnswer(t *testing.T) {
	history, final := run(CP)
	got := Check(history, final)
	want := Report{Requests: 5, Answered: 3, Acked: 2, StaleReads: 0, Lost: 0}
	if got != want {
		t.Fatalf("CP: got %+v, want %+v", got, want)
	}
	if history[2].Answered || history[4].Answered {
		t.Fatal("replica 2 answered without a majority")
	}
}

func TestLastWriterWinsAnswersAndLosesAnIncrement(t *testing.T) {
	history, final := run(APLastWriterWins)
	got := Check(history, final)
	// Both sides counted 1 + 1 = 2 from the same base; heal keeps one of them.
	want := Report{Requests: 5, Answered: 5, Acked: 3, StaleReads: 2, Lost: 1}
	if got != want || final != 2 {
		t.Fatalf("LWW: got %+v final %d, want %+v final 2", got, final, want)
	}
}

func TestMergeKeepsEveryIncrement(t *testing.T) {
	history, final := run(APMerge)
	got := Check(history, final)
	want := Report{Requests: 5, Answered: 5, Acked: 3, StaleReads: 2, Lost: 0}
	if got != want || final != 3 {
		t.Fatalf("merge: got %+v final %d, want %+v final 3", got, final, want)
	}
}

func TestNoPartitionNoTradeOff(t *testing.T) {
	for _, mode := range []Mode{CP, APLastWriterWins, APMerge} {
		c := New(3, mode)
		var history []Op
		for i := range 6 {
			history = append(history, Op{Kind: Inc, Replica: i % 3, Answered: c.Increment(i%3, int64(i+1))})
			v, ok := c.Read((i + 1) % 3)
			history = append(history, Op{Kind: Get, Replica: (i + 1) % 3, Answered: ok, Value: v})
		}
		v, _ := c.Read(0)
		if got := Check(history, v); got.Answered != 12 || got.StaleReads != 0 || got.Lost != 0 {
			t.Fatalf("mode %d without a partition: %+v", mode, got)
		}
	}
}

func TestMajorityNeedsMoreThanHalf(t *testing.T) {
	c := New(4, CP)
	c.Partition([]int{0, 1}, []int{2, 3})
	if c.HasMajority(0) || c.HasMajority(2) {
		t.Fatal("2 of 4 is not a majority")
	}
}
