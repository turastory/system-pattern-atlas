package flp

import "testing"

var split = [N]Value{Zero, One, One}

func TestAgreementHoldsInEveryExploredConfiguration(t *testing.T) {
	for _, rule := range []Rule{Keep, Coordinator} {
		pr := Protocol{Rule: rule, MaxRound: 3, AllowCrash: true}
		r := pr.Explore(Initial(split))
		if r.AgreementBroken != 0 {
			t.Fatalf("rule %d: %d configurations with two decisions", rule, r.AgreementBroken)
		}
		if r.Undecided == 0 {
			t.Fatalf("rule %d: expected runs that end undecided in the asynchronous model", rule)
		}
	}
}

func TestSomeInitialConfigurationIsBivalent(t *testing.T) {
	pr := Protocol{Rule: Coordinator, MaxRound: 3}
	// Neighbours that differ only in process 0's input: one is 0-valent, the other bivalent.
	if v := pr.Explore(Initial([N]Value{Zero, Zero, One})).RootValence; v != 1 {
		t.Fatalf("(0,0,1) valence %d, want 1 (only 0)", v)
	}
	if v := pr.Explore(Initial([N]Value{One, Zero, One})).RootValence; v != 3 {
		t.Fatalf("(1,0,1) valence %d, want 3 (bivalent)", v)
	}
}

func TestSchedulerKeepsItBivalentWithoutACrash(t *testing.T) {
	pr := Protocol{Rule: Coordinator, MaxRound: 100}
	tr := pr.KeepBivalent(Initial(split), 36, 2)
	if !tr.AllBivalent || tr.Decided || tr.Rounds != 6 {
		t.Fatalf("got bivalent=%v decided=%v rounds=%d", tr.AllBivalent, tr.Decided, tr.Rounds)
	}
	for _, p := range tr.Final.Procs {
		if p.Crashed || p.Decided != Unknown {
			t.Fatalf("process %+v", p)
		}
	}
}

func TestTimelyRoundsDecide(t *testing.T) {
	// After stabilization a process waits for every live one, so all see the same reports.
	pr := Protocol{Rule: Coordinator, MaxRound: 4, Timely: true, AllowCrash: true}
	r := pr.Explore(Initial(split))
	if r.Undecided != 0 || r.AgreementBroken != 0 {
		t.Fatalf("%+v", r)
	}
	// Without a coordinator, two live processes holding different bits never move.
	crashed := pr.Apply(Initial(split), Event{Kind: Crash, Proc: 2})
	keep := Protocol{Rule: Keep, MaxRound: 4, Timely: true}
	if r := keep.Explore(crashed); r.RootValence != 0 {
		t.Fatalf("keep after a crash: %+v", r)
	}
}

func TestCoinsDecideAgainstASchedulerThatCannotSeeThem(t *testing.T) {
	for seed := uint64(1); seed <= 200; seed++ {
		pr := Protocol{Rule: Coin, MaxRound: 100, Seed: seed}
		tr := pr.Split(Initial(split), 64)
		if !tr.Decided || !tr.Final.Agreement() {
			t.Fatalf("seed %d: decided=%v", seed, tr.Decided)
		}
	}
	keep := Protocol{Rule: Keep, MaxRound: 100}
	if tr := keep.Split(Initial(split), 20); tr.Decided {
		t.Fatal("Keep decided under the split scheduler")
	}
}
