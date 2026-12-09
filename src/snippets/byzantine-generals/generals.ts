/**
 * The oral-message algorithm OM(m) and the signed-message algorithm SM(m) of Lamport, Shostak
 * and Pease, "The Byzantine Generals Problem" (1982), the same as generals.go and signed.go.
 * General 0 commands; the loyal lieutenants must satisfy
 *
 * - IC1: all loyal lieutenants obey the same order;
 * - IC2: if the commander is loyal, every loyal lieutenant obeys the order he sends.
 *
 * A traitor's behaviour is a `Liar`: given the path a value went through (the traitor last) and
 * the receiver, it returns what the traitor sends. A missing message counts as RETREAT.
 */

export type Order = "attack" | "retreat" | "missing";

export type Liar = (path: readonly number[], to: number, honest: Order) => Order;

export interface Result {
  readonly obeys: ReadonlyMap<number, Order>;
  readonly messages: number;
}

/** The value a strict majority holds, else RETREAT (the paper's first choice). */
export function majority(values: readonly Order[]): Order {
  const attack = values.filter((v) => v === "attack").length;
  return 2 * attack > values.length ? "attack" : "retreat";
}

const received = (o: Order): Order => (o === "missing" ? "retreat" : o);

/** Algorithm OM(m) with generals 0..n-1. */
export function om(
  m: number,
  n: number,
  order: Order,
  traitors: ReadonlySet<number>,
  lie: Liar = (_path, _to, honest) => honest,
): Result {
  let messages = 0;
  const run = (
    level: number,
    commander: number,
    lieutenants: readonly number[],
    value: Order,
    before: readonly number[],
  ): Map<number, Order> => {
    const path = [...before, commander];
    // Step 1: the commander sends his value to every lieutenant.
    const got = new Map<number, Order>();
    for (const l of lieutenants) {
      const sent = traitors.has(commander) ? lie(path, l, value) : value;
      if (sent !== "missing") messages++;
      got.set(l, received(sent));
    }
    if (level === 0) return got;
    // Step 2: each lieutenant i acts as commander in OM(m-1) to send v_i to the others.
    const relayed = new Map<number, Map<number, Order>>();
    for (const i of lieutenants)
      relayed.set(
        i,
        run(
          level - 1,
          i,
          lieutenants.filter((j) => j !== i),
          got.get(i) ?? "retreat",
          path,
        ),
      );
    // Step 3: each lieutenant uses the majority of its own value and the values relayed to it.
    const out = new Map<number, Order>();
    for (const j of lieutenants)
      out.set(
        j,
        majority(
          lieutenants.map((i) =>
            i === j ? (got.get(j) ?? "retreat") : (relayed.get(i)?.get(j) ?? "retreat"),
          ),
        ),
      );
    return out;
  };
  const lieutenants = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const obeys = run(m, 0, lieutenants, order, []);
  return { obeys, messages };
}

export interface Verdict {
  readonly ic1: boolean;
  readonly ic2: boolean;
}

/** Which interactive consistency conditions the loyal lieutenants broke. */
export function check(
  obeys: ReadonlyMap<number, Order>,
  order: Order,
  traitors: ReadonlySet<number>,
): Verdict {
  const loyal = [...obeys].filter(([l]) => !traitors.has(l)).map(([, o]) => o);
  return {
    ic1: new Set(loyal).size > 1,
    ic2: !traitors.has(0) && loyal.some((o) => o !== order),
  };
}

/** Every message the traitors send in one OM(m) run, as "path>receiver". */
export function slots(m: number, n: number, traitors: ReadonlySet<number>): string[] {
  const out: string[] = [];
  om(m, n, "attack", traitors, (path, to, honest) => {
    out.push([...path, to].join(">"));
    return honest;
  });
  return out;
}

export interface Tally {
  readonly strategies: number;
  readonly broken: number;
}

const CHOICES: readonly Order[] = ["retreat", "attack", "missing"];

/** OM(m) for both orders and every assignment of attack, retreat or missing to every lie. */
export function enumerate(m: number, n: number, traitors: ReadonlySet<number>): Tally {
  const where = slots(m, n, traitors);
  const orders: Order[] = traitors.has(0) ? ["attack"] : ["attack", "retreat"];
  let strategies = 0;
  let broken = 0;
  for (const order of orders)
    for (let code = 0; code < 3 ** where.length; code++) {
      const choice = new Map<string, Order>();
      let c = code;
      for (const slot of where) {
        choice.set(slot, CHOICES[c % 3] ?? "missing");
        c = Math.floor(c / 3);
      }
      const r = om(
        m,
        n,
        order,
        traitors,
        (path, to) => choice.get([...path, to].join(">")) ?? "missing",
      );
      const v = check(r.obeys, order, traitors);
      strategies++;
      if (v.ic1 || v.ic2) broken++;
    }
  return { strategies, broken };
}

/** Messages OM(m) sends with n generals: (n-1) + (n-1)(n-2) + ... + (n-1)...(n-m-1). */
export function omMessages(m: number, n: number): number {
  let total = 0;
  let term = 1;
  for (let k = 0; k <= m; k++) {
    term *= n - 1 - k;
    total += term;
  }
  return total;
}

/**
 * SM(1) with n generals: the commander signs, each lieutenant countersigns and passes on an order
 * it sees for the first time, and obeys the order if it saw exactly one, else RETREAT. A traitor
 * can't forge: a lying commander picks which signed orders each lieutenant gets, and a lying
 * lieutenant picks to whom it passes the signed order it holds.
 */
export function sm1(
  n: number,
  order: Order,
  traitor: number,
  sends: (to: number) => readonly Order[] = () => [order],
  relays: (to: number) => boolean = () => true,
): Result {
  let messages = 0;
  const seen = Array.from({ length: n }, () => new Set<Order>());
  const queue: { order: Order; chain: number[]; to: number }[] = [];
  for (let to = 1; to < n; to++)
    for (const o of traitor === 0 ? sends(to) : [order]) {
      messages++;
      queue.push({ order: o, chain: [0], to });
    }
  while (queue.length > 0) {
    const d = queue.shift();
    if (!d || seen[d.to]?.has(d.order)) continue;
    seen[d.to]?.add(d.order);
    if (d.chain.length > 1) continue; // SM(1): only the commander's own message is passed on
    for (let to = 1; to < n; to++) {
      if (to === d.to || (d.to === traitor && !relays(to))) continue;
      messages++;
      queue.push({ order: d.order, chain: [...d.chain, d.to], to });
    }
  }
  const obeys = new Map<number, Order>();
  for (let i = 1; i < n; i++) {
    const v = seen[i] ?? new Set();
    obeys.set(i, v.size === 1 && v.has("attack") ? "attack" : "retreat");
  }
  return { obeys, messages };
}
