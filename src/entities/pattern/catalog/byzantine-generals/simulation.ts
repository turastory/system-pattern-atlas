/*
 * The scenes draw single runs of the snippet's OM(1) and SM(1) (site/src/snippets/
 * byzantine-generals/generals.ts) and the recorded tallies (recordedRuns.ts). The orders each
 * lieutenant obeys come from the snippet, so the code a reader copies and the scenes can't
 * disagree. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): a commander (top) orders attack to two lieutenants. Lieutenant
 * 2 is a traitor and tells lieutenant 1 the order was retreat. Lieutenant 1 can't tell who lies
 * and ends on retreat, while the loyal commander said attack. The viewer should notice that one
 * liar among three is enough to break agreement with the commander.
 */
import { RECORDED } from "@/entities/pattern/catalog/byzantine-generals/recordedRuns";
import { om, sm1, type Order } from "@/snippets/byzantine-generals/generals";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_400 } as const;

export type SceneId = "three" | "rules" | "four" | "messages" | "signed" | "comet";

export interface Sent {
  readonly from: number;
  readonly to: number;
  readonly order: Order;
  /** 1: the commander's message, 2: a lieutenant passing on what it got. */
  readonly round: 1 | 2;
  readonly lie: boolean;
}

export interface Run {
  readonly n: number;
  readonly traitor: number;
  readonly order: Order;
  readonly sent: readonly Sent[];
  readonly obeys: ReadonlyMap<number, Order>;
}

/** OM(1) where the traitor always says retreat, with every message in sending order. */
export function om1Run(n: number, traitor: number, order: Order = "attack"): Run {
  const lie = () => "retreat" as const;
  const traitors = new Set([traitor]);
  const sent: Sent[] = [];
  const got = new Map<number, Order>();
  for (let l = 1; l < n; l++) {
    const value = traitor === 0 ? lie() : order;
    got.set(l, value);
    sent.push({ from: 0, to: l, order: value, round: 1, lie: traitor === 0 });
  }
  for (let i = 1; i < n; i++)
    for (let j = 1; j < n; j++) {
      if (i === j) continue;
      const value = i === traitor ? lie() : (got.get(i) ?? "retreat");
      sent.push({ from: i, to: j, order: value, round: 2, lie: i === traitor });
    }
  return { n, traitor, order, sent, obeys: om(1, n, order, traitors, lie).obeys };
}

/** SM(1) with 3 generals: a traitorous commander signs attack for lieutenant 1, retreat for 2. */
export function signedRun(): Run {
  const sends = (to: number): Order[] => (to === 1 ? ["attack"] : ["retreat"]);
  const sent: Sent[] = [
    { from: 0, to: 1, order: "attack", round: 1, lie: true },
    { from: 0, to: 2, order: "retreat", round: 1, lie: true },
    { from: 1, to: 2, order: "attack", round: 2, lie: false },
    { from: 2, to: 1, order: "retreat", round: 2, lie: false },
  ];
  return { n: 3, traitor: 0, order: "attack", sent, obeys: sm1(3, "attack", 0, sends).obeys };
}

/** Messages shown at `share` (0 to 1) of a scene: round 1 from 15%, round 2 from 50%. */
export function shownAt(run: Run, share: number): number {
  const first = run.sent.filter((s) => s.round === 1).length;
  if (share < 0.15) return 0;
  return share < 0.5 ? first : run.sent.length;
}

/** Whether the loyal lieutenants of a run kept IC1 and IC2. */
export function consistent(run: Run): boolean {
  const loyal = [...run.obeys].filter(([l]) => l !== run.traitor).map(([, o]) => o);
  const ic1 = new Set(loyal).size <= 1;
  const ic2 = run.traitor === 0 || loyal.every((o) => o === run.order);
  return ic1 && ic2;
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "three":
      return ok(!consistent(om1Run(3, 2)) && (RECORDED.om1[0]?.broken ?? 0) > 0);
    case "rules":
      return ok(RECORDED.oneRound.byzantine.passing === 0 && RECORDED.oneRound.crash.passing > 0);
    case "four":
      return ok(consistent(om1Run(4, 3)) && RECORDED.om1.slice(1).every((r) => r.broken === 0));
    case "messages":
      return ok(
        RECORDED.messages.every((r, i, all) => i === 0 || r.measured > (all[i - 1]?.measured ?? 0)),
      );
    case "signed":
      return ok(consistent(signedRun()) && RECORDED.sm1.every((r) => r.broken === 0));
    case "comet":
      return ok(
        RECORDED.comet.prevotes.map((p) => p.majority).join() === "false,false,true,true" &&
          RECORDED.comet.equivocationDetected,
      );
  }
}
