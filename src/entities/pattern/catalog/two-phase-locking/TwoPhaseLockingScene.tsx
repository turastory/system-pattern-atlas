import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/two-phase-locking/copy";
import {
  simulate,
  type Frame,
  type Item,
  type Outcome,
  type SimulationParams,
  type TxName,
} from "@/entities/pattern/catalog/two-phase-locking/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { STATE } from "@/shared/sim/palette";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const TICK_MS = 700;
const HOLD_MS = 2_200;
const LANE_Y: Record<TxName, number> = { T1: 34, T2: 70 };
const ITEM_X: Record<Item, number> = { x: 66, y: 172 };
const ITEM_Y = 136;
const NAMES: readonly TxName[] = ["T1", "T2"];

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  inconsistent: "fail",
  cascade: "fail",
  serializable: "on",
  deadlock: "block",
};

/** The caption for the step a frame ran, or for the wait it shows. */
export function stepCaption(frame: Frame, copy: Copy): string {
  const tx = frame.actor;
  if (!tx || !frame.step) return "";
  const state = frame.tx[tx];
  switch (frame.step) {
    case "read":
      return copy.step.read(tx, frame.item ?? "", state.reads[frame.item ?? "x"] ?? 0);
    case "write":
      return copy.step.write(tx, frame.item ?? "", frame.values[frame.item ?? "x"]);
    case "work":
      return copy.step.work(tx);
    case "end":
      return state.status === "committed" ? copy.step.commit(tx) : copy.step.rollback(tx);
    case "deadlock":
      return copy.step.deadlock(tx);
    case "cascade":
      return copy.step.cascade(tx);
  }
}

/** Lock chips on an item, e.g. "T1 X". */
function locksOn(frame: Frame, item: Item): string {
  return NAMES.flatMap((tx) =>
    frame.tx[tx].locks.filter((lock) => lock.item === item).map((lock) => `${tx} ${lock.mode}`),
  ).join("  ");
}

/**
 * One fixed run of the model, looping with no controls: T1 and T2 on two lanes, one badge per
 * operation, amber dots while a transaction waits for a lock, the items x and y with their
 * values and the locks on them, and what T2 summed.
 */
export function TwoPhaseLockingScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(params), [params]);
  const last = run.frames.length - 1;
  const time = useLoopTime(TICK_MS * last + HOLD_MS, TICK_MS * last);
  const cursor = Math.min(last, Math.floor(time / TICK_MS));
  const frame = run.frames[cursor] as Frame;
  const stepX = (tick: number) => 46 + (tick - 0.5) * (292 / 9);
  const done = cursor === last;
  const waiter = NAMES.find((tx) => frame.tx[tx].waiting);
  const waiting = waiter ? frame.tx[waiter].waiting : null;
  const reads = frame.tx.T2.reads;
  const sum = reads.x !== undefined && reads.y !== undefined ? reads.x + reads.y : null;
  const caption =
    waiter && waiting && frame.actor !== waiter
      ? copy.step.wait(waiter, waiting.item, waiting.for)
      : stepCaption(frame, copy);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={9} mono>
        {copy.policy[params.policy]}
      </Label>
      {NAMES.map((tx) => (
        <TxLane
          key={tx}
          x={8}
          y={LANE_Y[tx]}
          w={336}
          label={tx}
          chipWidth={24}
          fontSize={11}
          tone={frame.tx[tx].status === "rolled-back" ? "fail" : undefined}
        />
      ))}
      {run.frames.slice(1).map((step) => {
        const seen = step.tick <= cursor;
        return NAMES.map((tx) => {
          if (step.actor === tx) {
            const bad = step.step === "deadlock" || step.step === "cascade";
            return (
              <StepBadge
                key={`${step.tick}-${tx}`}
                x={stepX(step.tick)}
                y={LANE_Y[tx]}
                n={step.tick}
                r={step.tick === cursor ? 9 : 7.5}
                tone={seen ? (bad ? "fail" : "on") : "idle"}
              />
            );
          }
          if (seen && step.tx[tx].waiting) {
            return (
              <circle
                key={`${step.tick}-${tx}`}
                cx={stepX(step.tick)}
                cy={LANE_Y[tx]}
                r={4}
                fill={STATE.block.strong}
              />
            );
          }
          return null;
        });
      })}

      {(["x", "y"] as const).map((item) => (
        <Node
          key={item}
          x={ITEM_X[item]}
          y={ITEM_Y}
          w={92}
          h={56}
          radius={8}
          role="store"
          tone={waiting?.item === item ? "block" : undefined}
        >
          <Label x={ITEM_X[item]} y={ITEM_Y - 10} size={15} weight={650} tone="on" mono>
            {`${item} = ${frame.values[item]}`}
          </Label>
          <Label x={ITEM_X[item]} y={ITEM_Y + 13} size={9.5} mono>
            {locksOn(frame, item) || "-"}
          </Label>
        </Node>
      ))}
      <ValueLabel
        x={290}
        y={ITEM_Y + 4}
        size={22}
        captionSize={9}
        caption={copy.sum}
        value={sum ?? "-"}
        tone={sum === null ? "idle" : sum === 100 ? "on" : "fail"}
        sub={frame.tx.T2.waited > 0 ? copy.waited(frame.tx.T2.waited) : undefined}
      />
      {done ? (
        <Label x={8} y={188} anchor="start" size={11} weight={650} tone={OUTCOME_TONE[run.outcome]}>
          {copy.outcome[run.outcome]}
        </Label>
      ) : null}
      {caption ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 12}
          anchor="end"
          size={9.5}
          mono
          tone={
            frame.step === "deadlock" || frame.step === "cascade" ? "fail" : waiter ? "block" : "on"
          }
        >
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
