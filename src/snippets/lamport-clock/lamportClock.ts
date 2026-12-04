/**
 * A Lamport clock (Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System",
 * CACM 1978). Each process keeps a counter:
 * - IR1: it increments the counter between any two of its events.
 * - IR2: a message carries the sender's counter; the receiver sets its counter past both that
 *   value and its own before the receive event.
 * Then a happened before b implies C(a) < C(b) (the Clock Condition). The converse does not
 * hold: a smaller counter says nothing about whether two events are related.
 * https://lamport.azurewebsites.net/pubs/time-clocks.pdf
 *
 * Ordering by (counter, process) extends happened-before to one total order that every process
 * computes the same way. The simulation on the page runs this code.
 */

export interface Timestamp {
  readonly counter: number;
  /** Breaks ties between equal counters. */
  readonly process: string;
}

export class LamportClock {
  private counter = 0;

  constructor(readonly process: string) {}

  /** The counter now, between events. */
  get now(): number {
    return this.counter;
  }

  /** A local event or a send; a message carries the returned timestamp. */
  tick(): Timestamp {
    this.counter += 1;
    return { counter: this.counter, process: this.process };
  }

  /** The receipt of a message stamped `message`. */
  receive(message: Timestamp): Timestamp {
    this.counter = Math.max(this.counter, message.counter);
    return this.tick();
  }
}

/** Negative when `a` comes first in the total order: counter, then process name. */
export function compareTimestamps(a: Timestamp, b: Timestamp): number {
  if (a.counter !== b.counter) return a.counter - b.counter;
  return a.process < b.process ? -1 : a.process > b.process ? 1 : 0;
}
