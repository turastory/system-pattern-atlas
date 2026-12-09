/**
 * A small model of the FLP setting, the same as consensus.go: three processes start with a bit
 * each, talk only by messages that may be delayed for any finite time, and must agree on a bit
 * although one may crash. A round-based vote in the style of Ben-Or:
 *
 * 1. Broadcast REPORT(x), wait for 2 reports (own included). Two reports for v: PROPOSE(v),
 *    otherwise PROPOSE(none).
 * 2. Wait for 2 proposals. Two PROPOSE(v) decide v; one sets x = v; with none the rule picks x
 *    (keep it, take the round's coordinator's report, or flip a coin).
 *
 * The scheduler is the adversary: one step lets one process stop waiting with the messages the
 * scheduler hands it. `explore` tries every choice; `timely` is the time after global
 * stabilization, when a process waits for every live process.
 */

export const N = 3;
export const QUORUM = 2;

/** 0, 1, PROPOSE(none) = 2, nothing yet = 3, a changed decision = 4. */
export type Value = 0 | 1 | 2 | 3 | 4;
export const NONE = 2;
export const UNKNOWN = 3;
export const CONFLICT = 4;

export type Rule = "keep" | "coordinator" | "coin";

export interface Protocol {
  readonly rule: Rule;
  readonly maxRound: number;
  readonly seed?: bigint;
  readonly timely?: boolean;
  readonly allowCrash?: boolean;
}

export interface Process {
  readonly round: number;
  /** 1 report, 2 propose, 0 stopped after maxRound. */
  readonly phase: number;
  readonly x: Value;
  readonly sent: Value;
  readonly decided: Value;
  readonly crashed: boolean;
  readonly coord: Value;
}

export interface Message {
  readonly phase: number;
  readonly round: number;
  readonly from: number;
  readonly to: number;
  readonly v: Value;
}

export interface Config {
  readonly procs: readonly Process[];
  readonly net: readonly Message[];
}

/** One scheduler choice: `proc` stops waiting with the messages from the senders in `from`. */
export type Event =
  | { readonly kind: "step"; readonly proc: number; readonly from: number }
  | { readonly kind: "crash"; readonly proc: number };

export const coordinatorOf = (round: number) => (round - 1) % N;

const isLate = (q: Process, m: Message) =>
  q.phase === 0 || m.round < q.round || (m.round === q.round && m.phase < q.phase);

function sortNet(net: Message[]): Message[] {
  return net.sort(
    (a, b) => a.round - b.round || a.phase - b.phase || a.from - b.from || a.to - b.to,
  );
}

function broadcast(procs: Process[], net: Message[], from: number, v: Value): void {
  const p = procs[from];
  if (!p) return;
  procs[from] = { ...p, sent: v };
  for (let to = 0; to < N; to++) {
    const q = procs[to];
    const m = { phase: p.phase, round: p.round, from, to, v };
    if (to === from || !q || q.crashed || isLate(q, m)) continue;
    net.push(m);
  }
}

export function initial(inputs: readonly Value[]): Config {
  const procs: Process[] = inputs.map((x) => ({
    round: 1,
    phase: 1,
    x,
    sent: UNKNOWN,
    decided: UNKNOWN,
    crashed: false,
    coord: UNKNOWN,
  }));
  const net: Message[] = [];
  inputs.forEach((x, i) => broadcast(procs, net, i, x));
  return { procs, net: sortNet(net) };
}

export function key(c: Config): string {
  return (
    c.procs
      .map((p) => [p.round, p.phase, p.x, p.sent, p.decided, p.crashed ? 1 : 0, p.coord].join("."))
      .join("|") +
    "/" +
    c.net.map((m) => `${m.phase}${m.round}${m.from}${m.to}${m.v}`).join(",")
  );
}

/** Bit 1 if some process decided 0, bit 2 if some process decided 1. */
export function decisions(c: Config): number {
  let mask = 0;
  for (const p of c.procs) if (p.decided === 0 || p.decided === 1) mask |= 1 << p.decided;
  return mask;
}

export function agreement(c: Config): boolean {
  return c.procs.every((p) => p.decided !== CONFLICT) && decisions(c) !== 3;
}

const bitCount = (x: number) => (x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1);

function waiting(c: Config, i: number): number {
  const p = c.procs[i];
  let mask = 0;
  for (const m of c.net)
    if (p && m.to === i && m.round === p.round && m.phase === p.phase) mask |= 1 << m.from;
  return mask;
}

/** The scheduler's choices in a fixed order: steps by process and sender set, then crashes. */
export function enabled(pr: Protocol, c: Config): Event[] {
  const out: Event[] = [];
  c.procs.forEach((p, i) => {
    if (p.crashed || p.phase === 0) return;
    const have = waiting(c, i);
    if (pr.timely) {
      let live = 0;
      c.procs.forEach((q, j) => {
        if (j !== i && !q.crashed) live |= 1 << j;
      });
      if (live !== 0 && (have & live) === live) out.push({ kind: "step", proc: i, from: live });
      return;
    }
    for (let sub = 1; sub < 1 << N; sub++)
      if ((sub & have) === sub && 1 + bitCount(sub) >= QUORUM)
        out.push({ kind: "step", proc: i, from: sub });
  });
  if (pr.allowCrash && !c.procs.some((p) => p.crashed))
    c.procs.forEach((p, i) => {
      if (p.phase !== 0) out.push({ kind: "crash", proc: i });
    });
  return out;
}

/** splitmix64 bit of (seed, i, round), as CoinFlip in consensus.go. */
export function coinFlip(seed: bigint, i: number, round: number): Value {
  const mask = (1n << 64n) - 1n;
  let z = seed ^ (BigInt(i) << 32n) ^ BigInt(round & 0xff);
  z = (z + 0x9e3779b97f4a7c15n) & mask;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & mask;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & mask;
  z ^= z >> 31n;
  return Number(z & 1n) as Value;
}

export function apply(pr: Protocol, c: Config, e: Event): Config {
  const procs = [...c.procs];
  let net = [...c.net];
  if (e.kind === "crash") {
    const p = procs[e.proc];
    if (p) procs[e.proc] = { ...p, crashed: true };
    net = net.filter((m) => m.to !== e.proc);
    return { procs, net: sortNet(net) };
  }
  const i = e.proc;
  const p = procs[i];
  if (!p) return c;
  const got: Value[] = [UNKNOWN, UNKNOWN, UNKNOWN];
  got[i] = p.sent;
  for (const m of net)
    if (m.to === i && m.round === p.round && m.phase === p.phase && (e.from & (1 << m.from)) !== 0)
      got[m.from] = m.v;
  // The rest of this phase's messages to i arrive late and are ignored.
  net = net.filter((m) => !(m.to === i && m.round === p.round && m.phase === p.phase));
  const zeros = got.filter((v) => v === 0).length;
  const ones = got.filter((v) => v === 1).length;
  if (p.phase === 1) {
    const v: Value = zeros >= QUORUM ? 0 : ones >= QUORUM ? 1 : NONE;
    procs[i] = { ...p, phase: 2, coord: got[coordinatorOf(p.round)] ?? UNKNOWN };
    broadcast(procs, net, i, v);
    return { procs, net: sortNet(net) };
  }
  let { x, decided } = p;
  if (zeros >= QUORUM || ones >= QUORUM) {
    const v: Value = ones >= QUORUM ? 1 : 0;
    decided = decided === UNKNOWN ? v : decided === v ? decided : CONFLICT;
    x = v;
  } else if (zeros > 0) x = 0;
  else if (ones > 0) x = 1;
  else if (pr.rule === "coordinator" && (p.coord === 0 || p.coord === 1)) x = p.coord;
  else if (pr.rule === "coin") x = coinFlip(pr.seed ?? 0n, i, p.round);
  if (p.round >= pr.maxRound) {
    procs[i] = { ...p, x, decided, phase: 0, sent: UNKNOWN };
    return { procs, net: sortNet(net) };
  }
  procs[i] = { ...p, x, decided, round: p.round + 1, phase: 1, coord: UNKNOWN };
  broadcast(procs, net, i, x);
  return { procs, net: sortNet(net) };
}

export interface Report {
  readonly states: number;
  readonly transitions: number;
  readonly bivalent: number;
  readonly rootValence: number;
  readonly agreementBroken: number;
  readonly undecidedEnds: number;
  readonly longestUndecided: number;
  readonly longestBivalent: number;
}

/** Every run from `root`, with equal configurations merged, as Explore in explore.go. */
export function explore(pr: Protocol, root: Config): Report {
  const index = new Map<string, number>();
  const reach: number[] = [];
  const undec: number[] = [];
  const biv: number[] = [];
  let transitions = 0;
  let bivalent = 0;
  let agreementBroken = 0;
  let undecidedEnds = 0;
  const visit = (c: Config): number => {
    const k = key(c);
    const known = index.get(k);
    if (known !== undefined) return known;
    const id = reach.length;
    index.set(k, id);
    reach.push(0);
    undec.push(-1);
    biv.push(-1);
    if (!agreement(c)) agreementBroken++;
    const succ = enabled(pr, c).map((e) => visit(apply(pr, c, e)));
    transitions += succ.length;
    const decided = decisions(c);
    let r = decided;
    for (const s of succ) r |= reach[s] ?? 0;
    let u = decided === 0 ? 0 : -1;
    let b = r === 3 ? 0 : -1;
    if (r === 3) bivalent++;
    for (const s of succ) {
      if (u >= 0 && (undec[s] ?? -1) >= 0) u = Math.max(u, (undec[s] ?? 0) + 1);
      if (b >= 0 && (biv[s] ?? -1) >= 0) b = Math.max(b, (biv[s] ?? 0) + 1);
    }
    if (succ.length === 0 && decided === 0) undecidedEnds++;
    reach[id] = r;
    undec[id] = u;
    biv[id] = b;
    return id;
  };
  const root0 = visit(root);
  return {
    states: reach.length,
    transitions,
    bivalent,
    rootValence: reach[root0] ?? 0,
    agreementBroken,
    undecidedEnds,
    longestUndecided: Math.max(undec[root0] ?? 0, 0),
    longestBivalent: Math.max(biv[root0] ?? 0, 0),
  };
}

/** Bits some run can still decide, looking `rounds` rounds past the furthest process. */
export function valence(pr: Protocol, c: Config, rounds: number): number {
  const furthest = Math.max(...c.procs.map((p) => p.round));
  return explore({ ...pr, maxRound: furthest + rounds }, c).rootValence;
}
