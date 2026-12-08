// Package tdd is the bowling kata of the test-driven-development entry, ported from the TypeScript
// code as it stands after the last refactor. In the TypeScript kata, strikes, spares, the frame
// limit and the roll range each came in with a failing test. The suite checks only Score, so the
// frames can be laid out differently without touching a test.
package tdd

import "fmt"

type frame struct {
	first int // index in rolls of the frame's first roll
	rolls []int
}

func sum(pins []int) int {
	total := 0
	for _, p := range pins {
		total += p
	}
	return total
}

func framesOf(rolls []int) ([]frame, error) {
	var frames []frame
	for first := 0; len(frames) < 10 && first < len(rolls); {
		size := 2
		if rolls[first] == 10 {
			size = 1
		}
		end := min(first+size, len(rolls))
		f := frame{first: first, rolls: rolls[first:end]}
		if sum(f.rolls) > 10 {
			return nil, fmt.Errorf("a frame knocks down at most 10 pins, got %v", f.rolls)
		}
		frames = append(frames, f)
		first = end
	}
	return frames, nil
}

// bonusRolls is two for a strike, one for a spare and none for an open frame.
func bonusRolls(f frame) int {
	switch {
	case f.rolls[0] == 10:
		return 2
	case sum(f.rolls) == 10:
		return 1
	default:
		return 0
	}
}

// Score returns the score of a complete game, given the pins knocked down by each roll in order.
func Score(rolls []int) (int, error) {
	for _, pins := range rolls {
		if pins < 0 || pins > 10 {
			return 0, fmt.Errorf("a roll knocks down 0 to 10 pins, got %d", pins)
		}
	}
	frames, err := framesOf(rolls)
	if err != nil {
		return 0, err
	}
	total := 0
	for _, f := range frames {
		next := f.first + len(f.rolls)
		end := min(next+bonusRolls(f), len(rolls))
		total += sum(f.rolls) + sum(rolls[next:end])
	}
	return total, nil
}
