import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/gap-lock/copy";
import { sessionsOf, stepView, type RecordedRun } from "@/entities/pattern/catalog/gap-lock/replay";
import { runFor, type Params } from "@/entities/pattern/catalog/gap-lock/simulation";
import {
  axisPath,
  indexRowsAt,
  liveOutcome,
  outcomeTone,
  shortStatement,
  stepArgument,
  stepTone,
  waitSpans,
  type IndexRow,
  type LiveOutcome,
} from "@/entities/pattern/catalog/gap-lock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/gap-lock/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const LANE_TOP = 44;
const LANE_PITCH = 40;
const ROW_PITCH = 84;
const BOX = 22;
const KEY_X0 = 56;
const SUP = { x: 296, w: 48 } as const;
const STEP_MS = 720;
const HOLD_MS = 2_000;
/** Key ranges along each index line, so new keys land between the old ones. */
const DOMAIN: Record<IndexRow["index"], readonly [number, number]> = {
  idx_room: [5, 37],
  PRIMARY: [0, 7],
};

const stepX = (n: number, steps: number) => 54 + ((n - 1) * 280) / Math.max(1, steps - 1);

function keyX(index: IndexRow["index"], key: number): number {
  const [lo, hi] = DOMAIN[index];
  return KEY_X0 + ((key - lo) / (hi - lo)) * (SUP.x - 10 - KEY_X0);
}

function outcomeText(outcome: LiveOutcome, copy: Copy): string {
  const head = copy.outcomes[outcome.kind];
  switch (outcome.kind) {
    case "running":
      return "";
    case "blocked":
      return `${head}, ${copy.outcomeSub.blocked(outcome.rooms.join(", "), outcome.holder, outcome.done)}`;
    case "deadlock":
      return `${head}, ${copy.outcomeSub.deadlock(outcome.step.session, outcome.step.errorCode, outcome.step.sqlstate)}`;
    case "duplicate":
      return `${head}, ${copy.outcomeSub.duplicate(outcome.room)}`;
    case "free":
      return `${head}, ${copy.outcomeSub.free(outcome.inserts)}`;
  }
}

/**
 * Stacks short mono labels (8.5 units) without overlap: each call returns the lowest level where
 * a label of `text` centred at `x` clears every label placed before it.
 */
function labelLevels() {
  const levels: (readonly [number, number])[][] = [];
  return (x: number, text: string) => {
    const half = (text.length * 8.5 * 0.66) / 2 + 3;
    const span = [x - half, x + half] as const;
    let level = levels.findIndex((taken) =>
      taken.every(([from, to]) => span[1] < from || span[0] > to),
    );
    if (level < 0) level = levels.push([]) - 1;
    levels[level]?.push(span);
    return level;
  };
}

/** One index line: keys, the supremum, locked gaps as bands and every lock's LOCK_MODE. */
function IndexLine({ row, y, copy }: { row: IndexRow; y: number; copy: Copy }) {
  // Entries with the same key (a room booked twice) sit side by side.
  const xs = row.entries.map((entry) => {
    const same = row.entries.filter((other) => other.key === entry.key);
    const at = same.indexOf(entry);
    return keyX(row.index, entry.key) + (at - (same.length - 1) / 2) * (BOX + 4);
  });
  const gapEdges = (before: number) => {
    const left = before > 0 ? (xs[before - 1] ?? KEY_X0) + BOX / 2 + 2 : KEY_X0 - BOX;
    const right = before < xs.length ? (xs[before] ?? SUP.x) - BOX / 2 - 2 : SUP.x - 2;
    return { left, right };
  };
  const waiting = row.locks.filter((lock) => lock.waiting && lock.insertKey !== null);
  const labels: { x: number; text: string; tone: "on" | "block" }[] = [];
  for (const lock of row.locks) {
    if (lock.insertIntention) continue;
    const x =
      lock.record !== null
        ? (xs[lock.record] ?? 0)
        : lock.gapBefore !== null
          ? (() => {
              const { left, right } = gapEdges(lock.gapBefore);
              return lock.gapBefore === xs.length ? SUP.x + SUP.w / 2 : (left + right) / 2;
            })()
          : 0;
    labels.push({ x, text: `${lock.session} ${lock.mode}`, tone: "block" });
  }
  const supremumLocked = row.locks.some(
    (lock) => !lock.insertIntention && lock.gapBefore === xs.length,
  );
  const levelFor = labelLevels();
  const belowLevel = labelLevels();

  return (
    <g>
      <Label x={8} y={y} anchor="start" size={9.5} mono weight={600}>
        {copy.columns[row.index]}
      </Label>
      <path
        d={axisPath(
          KEY_X0 - BOX,
          SUP.x,
          y,
          [...xs, ...waiting.map((lock) => keyX(row.index, lock.insertKey ?? 0))],
          BOX,
        )}
        stroke={WIRE}
        strokeWidth={1.2}
      />
      {row.locks
        .filter((lock) => !lock.insertIntention && lock.gapBefore !== null)
        .map((lock, index) => {
          const { left, right } = gapEdges(lock.gapBefore ?? 0);
          if (lock.gapBefore === xs.length) return null;
          return (
            <rect
              key={`gap-${index}`}
              x={left}
              y={y - BOX / 2}
              width={Math.max(2, right - left)}
              height={BOX}
              rx={3}
              fill={STATE.block.soft}
              stroke={STATE.block.strong}
              strokeWidth={1}
              opacity={0.9}
            />
          );
        })}
      {row.entries.map((entry, position) => {
        const x = xs[position] ?? 0;
        const locked = row.locks.some((lock) => lock.record === position);
        return (
          <g key={entry.id}>
            <rect
              x={x - BOX / 2}
              y={y - BOX / 2}
              width={BOX}
              height={BOX}
              rx={3}
              fill={entry.duplicate ? STATE.fail.soft : PAPER}
              stroke={locked ? STATE.block.strong : entry.duplicate ? STATE.fail.strong : INK}
              strokeWidth={locked ? 2 : 1.1}
              strokeDasharray={entry.writer ? "3 2" : undefined}
            />
            <text
              x={x}
              y={y + 0.5}
              fontSize={10.5}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={entry.duplicate ? STATE.fail.ink : INK}
              className="font-mono"
            >
              {entry.key}
            </text>
            {entry.writer ? (
              <Label
                x={x}
                y={y + BOX / 2 + 9 + belowLevel(x, entry.writer) * 12.5}
                size={8.5}
                mono
                tone="on"
              >
                {entry.writer}
              </Label>
            ) : null}
          </g>
        );
      })}
      {waiting.map((lock) => {
        const x = keyX(row.index, lock.insertKey ?? 0);
        return (
          <g key={`wait-${lock.session}`}>
            <rect
              x={x - BOX / 2}
              y={y - BOX / 2}
              width={BOX}
              height={BOX}
              rx={3}
              fill={PAPER}
              stroke={STATE.block.strong}
              strokeWidth={1.3}
              strokeDasharray="3 2"
            />
            <text
              x={x}
              y={y + 0.5}
              fontSize={10.5}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={STATE.block.ink}
              className="font-mono"
            >
              {lock.insertKey}
            </text>
            <Label
              x={x}
              y={y + BOX / 2 + 9 + belowLevel(x, `${lock.session} ${copy.waiting}`) * 12.5}
              size={8.5}
              mono
              tone="block"
            >
              {`${lock.session} ${copy.waiting}`}
            </Label>
          </g>
        );
      })}
      <rect
        x={SUP.x}
        y={y - BOX / 2}
        width={SUP.w}
        height={BOX}
        rx={3}
        fill={supremumLocked ? STATE.block.soft : PAPER}
        stroke={supremumLocked ? STATE.block.strong : WIRE}
        strokeWidth={1}
        strokeDasharray="2 2"
      />
      <Label x={SUP.x + SUP.w / 2} y={y + 0.5} size={7.5} mono>
        {copy.supremum}
      </Label>
      {labels.map((label) => {
        const x = Math.min(label.x, WIDTH - 4 - label.text.length * 2.6);
        const level = levelFor(x, label.text);
        return (
          <Label
            key={`${label.text}-${label.x}`}
            x={x}
            y={y - BOX / 2 - 8 - level * 12.5}
            size={8.5}
            mono
            tone={label.tone}
          >
            {label.text}
          </Label>
        );
      })}
    </g>
  );
}

/**
 * One recorded run, step by step and looping like the card thumbnail: no controls. The lanes
 * show each statement, the index lines the locks performance_schema.data_locks reported after
 * it, and the caption the statement just sent; the outcome stays once every step has run.
 */
export function GapLockScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const run: RecordedRun = useMemo(() => runFor(VERIFIED, params), [params]);
  const steps = run.steps.length;
  const sessions = sessionsOf(run);
  const time = useLoopTime(STEP_MS * steps + HOLD_MS, STEP_MS * steps);
  const cursor = Math.min(steps, Math.floor(time / STEP_MS));
  const progress = cursor < steps ? time / STEP_MS - cursor : 0;
  const ended = cursor >= steps;
  const laneY = (session: string) => LANE_TOP + sessions.indexOf(session) * LANE_PITCH;
  const rows = indexRowsAt(run, cursor);
  const rowsTop = LANE_TOP + (sessions.length - 1) * LANE_PITCH + 82;
  const height = rowsTop + (rows.length - 1) * ROW_PITCH + 60;
  const outcome = liveOutcome(run, cursor);
  const current = cursor > 0 ? run.steps[cursor - 1] : undefined;

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {`${copy.databases[params.db as "mysql" | "postgresql"]}  ${params.transaction_isolation.replace("-", " ")}`}
      </Label>
      {sessions.map((session) => (
        <TxLane
          key={session}
          x={8}
          y={laneY(session)}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={12}
        />
      ))}
      {waitSpans(run, cursor, progress).map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [stepX(span.from, steps), laneY(span.session)],
            [stepX(span.to, steps), laneY(span.session)],
          ]}
          tone="block"
          weight={5}
          arrow={false}
        />
      ))}
      {run.steps.map((step, index) => {
        const view = stepView(step, index, cursor);
        const argument = stepArgument(step);
        const note =
          view.kind === "waiting"
            ? copy.wait
            : view.kind === "failed"
              ? step.errorCode || step.sqlstate
              : view.kind === "done"
                ? argument
                : null;
        return (
          <g key={index}>
            <StepBadge
              x={stepX(index + 1, steps)}
              y={laneY(step.session)}
              n={index + 1}
              r={index + 1 === cursor ? 10.5 : 9}
              tone={stepTone(view)}
            />
            {note ? (
              <Label
                x={stepX(index + 1, steps)}
                y={laneY(step.session) + 21}
                size={9}
                mono
                tone={view.kind === "failed" ? "fail" : view.kind === "waiting" ? "block" : "on"}
              >
                {note}
              </Label>
            ) : null}
          </g>
        );
      })}

      {rows.map((row, index) => (
        <IndexLine key={row.index} row={row} y={rowsTop + index * ROW_PITCH} copy={copy} />
      ))}

      {ended ? (
        <Label
          x={WIDTH - 8}
          y={height - 10}
          anchor="end"
          size={10.5}
          weight={700}
          tone={outcomeTone(outcome.kind)}
        >
          {outcomeText(outcome, copy)}
        </Label>
      ) : current ? (
        <Label x={WIDTH - 8} y={height - 10} anchor="end" size={9} mono tone="on">
          {`${current.session} ${shortStatement(current)}`}
        </Label>
      ) : null}
    </Diagram>
  );
}
