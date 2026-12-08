package tdd

import "testing"

func rollMany(n, pins int) []int {
	rolls := make([]int, n)
	for i := range rolls {
		rolls[i] = pins
	}
	return rolls
}

// The same cases, in the same order, as the TypeScript suite the recorded kata grew one failing
// test at a time.
func TestScore(t *testing.T) {
	cases := []struct {
		name  string
		rolls []int
		want  int
	}{
		{"gutter game", rollMany(20, 0), 0},
		{"all ones", rollMany(20, 1), 20},
		{"one spare", append([]int{5, 5, 3}, rollMany(17, 0)...), 16},
		{"one strike", append([]int{10, 3, 4}, rollMany(16, 0)...), 24},
		{"perfect game", rollMany(12, 10), 300},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := Score(c.rolls)
			if err != nil {
				t.Fatal(err)
			}
			if got != c.want {
				t.Fatalf("got %d, want %d", got, c.want)
			}
		})
	}
}

func TestScoreRejects(t *testing.T) {
	cases := []struct {
		name  string
		rolls []int
	}{
		{"a frame of more than 10 pins", append([]int{6, 5}, rollMany(18, 0)...)},
		{"a roll below 0 pins", append([]int{-1, 1}, rollMany(18, 0)...)},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := Score(c.rolls); err == nil {
				t.Fatal("want an error")
			}
		})
	}
}
