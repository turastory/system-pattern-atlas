package fallacies

import "testing"

func lossy(seed uint32) *Network {
	return &Network{LossRate: 0.02, OneWayMs: 20, JitterMs: 10, Rng: NewRng(seed)}
}

var naive = Policy{}

var careful = Policy{
	AttemptTimeoutMs:  100,
	MaxAttempts:       4,
	InitialBackoffMs:  100,
	MaxBackoffMs:      1000,
	BackoffMultiplier: 2,
	DeadlineMs:        1500,
}

func TestReliableNetworkHidesTheProblem(t *testing.T) {
	net := &Network{OneWayMs: 20, JitterMs: 10, Rng: NewRng(1)}
	r := Run(net, naive, 500)
	if r.OK != 500 || r.Charges != 500 || r.Duplicates != 0 {
		t.Fatalf("lossless network: %+v", r)
	}
}

func TestNaiveClientHangsOnLoss(t *testing.T) {
	r := Run(lossy(1), naive, 1000)
	if r.Hung == 0 || r.OK+r.Hung != 1000 || r.Failed != 0 {
		t.Fatalf("naive client on a lossy network: %+v", r)
	}
	if r.ChargedNotOK == 0 {
		t.Fatalf("a lost reply should leave some charged calls hanging: %+v", r)
	}
}

func TestRetryWithoutKeyChargesTwice(t *testing.T) {
	r := Run(lossy(1), careful, 1000)
	if r.Hung != 0 || r.Duplicates == 0 {
		t.Fatalf("retries without a key: %+v", r)
	}
}

func TestIdempotencyKeyChargesOnce(t *testing.T) {
	p := careful
	p.UseIdempotencyKey = true
	r := Run(lossy(1), p, 1000)
	if r.Hung != 0 || r.Duplicates != 0 || r.Charges > r.Calls {
		t.Fatalf("retries with a key: %+v", r)
	}
}

func TestBackoffStopsAtDeadline(t *testing.T) {
	// Every message is lost: each attempt waits 100 ms, then backs off 100, 200, 400 ms.
	net := &Network{LossRate: 1, OneWayMs: 20, Rng: NewRng(1)}
	c := Call(net, &Server{}, careful, 0)
	if c.Outcome != Failed || c.Attempts != 4 || c.Ms != 4*100+100+200+400 {
		t.Fatalf("all lost: %+v", c)
	}
	short := careful
	short.DeadlineMs = 500
	c = Call(net, &Server{}, short, 0)
	if c.Outcome != Failed || c.Attempts != 2 {
		t.Fatalf("deadline 500 ms: %+v", c)
	}
}

func TestFetchPaysOneRoundTripPerCall(t *testing.T) {
	net := &Network{OneWayMs: 20, BytesPerMs: 1250, Rng: NewRng(1)}
	chatty := FetchMs(net, 100, 1, 2048)
	batch := FetchMs(net, 1, 100, 2048)
	if chatty <= 10*batch {
		t.Fatalf("100 calls %.2f ms, one call %.2f ms", chatty, batch)
	}
	all := FetchMs(net, 1, 10000, 2048)
	if all <= chatty {
		t.Fatalf("fetching everything %.2f ms should pass 100 small calls %.2f ms", all, chatty)
	}
}

func TestPercentileNearestRank(t *testing.T) {
	values := []float64{5, 1, 4, 2, 3}
	if Percentile(values, 0.5) != 3 || Percentile(values, 0.99) != 5 || Percentile(nil, 0.5) != 0 {
		t.Fatal("nearest rank")
	}
}

func TestSameSeedSameRun(t *testing.T) {
	if Run(lossy(7), careful, 300) != Run(lossy(7), careful, 300) {
		t.Fatal("a seed should replay the same run")
	}
}
