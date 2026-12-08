/**
 * Bowling score, the kata the test-driven-development entry built one failing test at a time.
 * Each frame is a strike (one roll of 10) or two rolls; a strike adds the next two rolls as a
 * bonus and a spare adds the next one. The tenth frame's bonus rolls are not frames of their own.
 *
 * This is the state after the later refactor: the index loop became a list of frames, and the
 * suite in bowling.test.ts caught the first try, which took the bonus from the next frame.
 */

interface Frame {
  /** Index in `rolls` of the frame's first roll. */
  readonly first: number;
  readonly rolls: readonly number[];
}

const sum = (pins: readonly number[]): number => pins.reduce((total, roll) => total + roll, 0);

function framesOf(rolls: readonly number[]): Frame[] {
  const frames: Frame[] = [];
  let first = 0;
  while (frames.length < 10 && first < rolls.length) {
    const size = rolls[first] === 10 ? 1 : 2;
    const frame = rolls.slice(first, first + size);
    if (sum(frame) > 10) throw new RangeError(`a frame knocks down at most 10 pins, got ${frame}`);
    frames.push({ first, rolls: frame });
    first += size;
  }
  return frames;
}

/** Bonus rolls a frame earns: two for a strike, one for a spare, none for an open frame. */
function bonusRolls(frame: Frame): number {
  if (frame.rolls[0] === 10) return 2;
  return sum(frame.rolls) === 10 ? 1 : 0;
}

/** The score of a complete game, given the pins knocked down by each roll in order. */
export function score(rolls: readonly number[]): number {
  for (const pins of rolls) {
    if (pins < 0 || pins > 10) throw new RangeError(`a roll knocks down 0 to 10 pins, got ${pins}`);
  }
  return framesOf(rolls).reduce((total, frame) => {
    const next = frame.first + frame.rolls.length;
    return total + sum(frame.rolls) + sum(rolls.slice(next, next + bonusRolls(frame)));
  }, 0);
}
