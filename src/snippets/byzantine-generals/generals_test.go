package byzantine

import "testing"

func TestThreeGeneralsCannotHandleOneTraitor(t *testing.T) {
	// OM(1) with n = 3: a lying lieutenant makes the other obey RETREAT although the loyal
	// commander ordered ATTACK.
	lie := func(path []int8, to int8, honest Order) Order { return Retreat }
	r := OM(1, 3, Attack, map[int8]bool{2: true}, lie)
	if r.Obeys[1] != Retreat {
		t.Fatalf("lieutenant 1 obeys %s", r.Obeys[1])
	}
	// No rule of the form (order from the commander, order relayed) works for both lieutenants.
	if _, passing, _ := SearchRules(Byzantine); passing != 0 {
		t.Fatalf("%d rule pairs survive a Byzantine general", passing)
	}
	// When the faulty general can only stay silent, some rule pairs do.
	if _, passing, _ := SearchRules(Crash); passing == 0 {
		t.Fatal("no rule pair survives a crash")
	}
}

func TestFourGeneralsHandleEveryTraitorStrategy(t *testing.T) {
	strategies := 0
	for traitor := int8(0); traitor < 4; traitor++ {
		tally := Enumerate(1, 4, map[int8]bool{traitor: true})
		if tally.Broken != 0 {
			t.Fatalf("traitor %d: %s", traitor, tally.Example)
		}
		strategies += tally.Strategies
	}
	if strategies != 81 {
		t.Fatalf("enumerated %d strategies, want 81", strategies)
	}
}

func TestSevenGeneralsHandleTwoTraitors(t *testing.T) {
	tally := Sample(2, 7, map[int8]bool{0: true, 3: true}, 300, 1)
	if tally.Broken != 0 {
		t.Fatal(tally.Example)
	}
}

func TestSignedMessagesLetThreeGeneralsHandleOneTraitor(t *testing.T) {
	for traitor := int8(0); traitor < 3; traitor++ {
		if tally := EnumerateSM1(3, traitor); tally.Broken != 0 {
			t.Fatalf("traitor %d: %+v", traitor, tally)
		}
	}
}

func TestMessageCountMatchesTheRecursion(t *testing.T) {
	for m := 0; m <= 3; m++ {
		n := 3*m + 1
		if got := OM(m, n, Attack, nil, nil).Messages; got != OMMessages(m, n) {
			t.Fatalf("OM(%d) with %d generals sent %d, want %d", m, n, got, OMMessages(m, n))
		}
	}
}
