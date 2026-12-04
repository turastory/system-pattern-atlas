package partitioning

import (
	"bufio"
	"fmt"
	"os"
	"strings"
	"testing"
)

// The cases of UtilsTest.testMurmur2 in apache/kafka 4.1.
func TestMurmur2MatchesKafka(t *testing.T) {
	cases := map[string]int32{
		"21":                         -973932308,
		"foobar":                     -790332482,
		"a-little-bit-long-string":   -985981536,
		"a-little-bit-longer-string": -1486304829,
		"lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8": -58897971,
		"abc": 479470107,
	}
	for in, want := range cases {
		if got := Murmur2([]byte(in)); got != want {
			t.Errorf("murmur2(%q) = %d, want %d", in, got, want)
		}
	}
}

// research/verify/partition-ordering/run.sh recorded where Kafka 4.1.1 put keys A..Z with 3 and
// then 4 partitions (evidence/verify/partition-ordering/results.tsv).
func TestPartitionsMatchRecordedRun(t *testing.T) {
	f, err := os.Open("../../../evidence/verify/partition-ordering/results.tsv")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	seen := 0
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		cols := strings.Split(scanner.Text(), "\t")
		if len(cols) != 3 || cols[0] != "letters" || len(cols[1]) != 1 {
			continue
		}
		p3, _ := PartitionForKey(cols[1], 3)
		p4, _ := PartitionForKey(cols[1], 4)
		if got := fmt.Sprintf("%d>%d", p3, p4); got != cols[2] {
			t.Errorf("key %s: got %s, Kafka put it at %s", cols[1], got, cols[2])
		}
		seen++
	}
	if seen != 26 {
		t.Fatalf("checked %d keys, want 26", seen)
	}
}

func TestSequencer(t *testing.T) {
	s := NewSequencer()
	var got []Verdict
	for _, e := range []struct {
		key string
		seq int
	}{{"A", 1}, {"D", 1}, {"A", 3}, {"A", 2}, {"A", 2}} {
		got = append(got, s.Admit(e.key, e.seq))
	}
	want := []Verdict{Apply, Apply, Early, Apply, Duplicate}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	if _, err := PartitionForKey("A", 0); err == nil {
		t.Fatal("want an error for 0 partitions")
	}
}
