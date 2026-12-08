package propertybasedtesting

import (
	"math/rand"
	"os"
	"reflect"
	"strconv"
	"strings"
	"testing"
	"testing/quick"
)

// runsText is a text built from runs of one letter, 1 to 20 long, so runs of ten or more turn up.
// testing/quick calls Generate for every case; a plain string would be random Unicode instead.
type runsText string

func (runsText) Generate(r *rand.Rand, size int) reflect.Value {
	var b strings.Builder
	for range r.Intn(size + 1) {
		b.WriteString(strings.Repeat(string(rune('a'+r.Intn(3))), 1+r.Intn(20)))
	}
	return reflect.ValueOf(runsText(b.String()))
}

// split is an amount up to 10,000,000 cents and a number of shares from 1 to 100.
type split struct {
	Cents int64
	N     int
}

func (split) Generate(r *rand.Rand, _ int) reflect.Value {
	return reflect.ValueOf(split{Cents: r.Int63n(10_000_001), N: 1 + r.Intn(100)})
}

// The seed is 1 unless QUICK_SEED names another, and it is logged, so any failure can be replayed.
// MaxCount 0 keeps testing/quick's default of 100 cases, which go test -quickchecks=N raises.
func config(t *testing.T) *quick.Config {
	seed := int64(1)
	if s, err := strconv.ParseInt(os.Getenv("QUICK_SEED"), 10, 64); err == nil {
		seed = s
	}
	t.Logf("QUICK_SEED=%d", seed)
	return &quick.Config{Rand: rand.New(rand.NewSource(seed))}
}

func TestEncodeExamples(t *testing.T) {
	for text, want := range map[string]string{"": "", "a": "1a", "aaab": "3a1b", "abc": "1a1b1c"} {
		if got, err := Encode(text); err != nil || got != want {
			t.Errorf("Encode(%q) = %q, %v; want %q", text, got, err, want)
		}
	}
	if _, err := Encode("a1"); err == nil {
		t.Error("Encode(\"a1\") accepted a digit")
	}
}

// The counterexample fast-check shrank to in the recorded runs, kept as an example.
func TestDecodeTenOfOneLetter(t *testing.T) {
	if !Roundtrips("aaaaaaaaaa") {
		t.Fatalf("Decode(Encode(%q)) = %q", "aaaaaaaaaa", Decode("10a"))
	}
}

func TestRoundtripProperty(t *testing.T) {
	if err := quick.Check(func(text runsText) bool { return Roundtrips(string(text)) }, config(t)); err != nil {
		t.Error(err)
	}
}

func TestSplitProperty(t *testing.T) {
	if err := quick.Check(func(s split) bool { return SplitHolds(s.Cents, s.N) }, config(t)); err != nil {
		t.Error(err)
	}
}

// The counterexample the recorded runs shrank to for the rounding bug: 1 cent in 2 shares.
func TestSplitOneCentInTwo(t *testing.T) {
	if got, _ := SplitCents(1, 2); !reflect.DeepEqual(got, []int64{1, 0}) {
		t.Fatalf("SplitCents(1, 2) = %v", got)
	}
}
