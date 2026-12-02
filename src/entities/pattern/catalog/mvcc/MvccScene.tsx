import { useMemo } from "react";

import { COPY, rowName } from "@/entities/pattern/catalog/mvcc/copy";
import type { SimulationParams } from "@/entities/pattern/catalog/mvcc/simulation";
import {
  cleanupHeld,
  snapshotSpan,
  stageRun,
  stateAt,
  type LaneName,
  type StageEvent,
  type StageState,
} from "@/entities/pattern/catalog/mvcc/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 268;
const EVENT_MS = 520;
const HOLD_MS = 2_000;
const LANE_Y: Record<LaneName, number> = { L: 30, W: 62, cleanup: 94 };
const STORE_TOP = 122;
const CELL = { w: 28, h: 14, pitch: 16 } as const;

const TONE = {
  live: { fill: PAPER, stroke: INK, dash: undefined, ink: INK },
  held: {
    fill: STATE.block.soft,
    stroke: STATE.block.strong,
    dash: undefined,
    ink: STATE.block.ink,
  },
  dead: { fill: PAPER, stroke: WIRE, dash: "2 2", ink: "#8a8f98" },
  free: { fill: "none", stroke: GRID, dash: "2 2", ink: INK },
} as const;

function caption(event: StageEvent, copy: Copy): string {
  switch (event.kind) {
    case "begin":
      return copy.story.begin;
    case "update":
      return copy.story.update(event.tick);
    case "commit":
      return copy.story.commit;
    case "vacuum":
      return copy.vacuumNote(event.state.cleanup?.removed ?? 0, event.state.cleanup?.held ?? 0);
    case "purge":
      return copy.purgeRun(event.tick, event.state.cleanup?.removed ?? 0);
  }
}

/** PostgreSQL: the heap's pages, each slot a row version (a3 = row a, value 3). */
function Heap({ state, perPage }: { state: StageState; perPage: number }) {
  return (
    <>
      {Array.from({ length: state.pages }, (_, page) => {
        const x = 8 + page * (CELL.w + 8);
        return (
          <g key={page}>
            <rect
              x={x}
              y={STORE_TOP}
              width={CELL.w + 4}
              height={perPage * CELL.pitch + 4}
              rx={3}
              fill="none"
              stroke={GRID}
              strokeWidth={1}
            />
            {Array.from({ length: perPage }, (_, index) => {
              const slot = state.slots[page * perPage + index];
              const tone = TONE[slot?.kind ?? "free"];
              const y = STORE_TOP + 3 + index * CELL.pitch;
              return (
                <g key={index}>
                  <rect
                    x={x + 2}
                    y={y}
                    width={CELL.w}
                    height={CELL.h}
                    rx={2}
                    fill={tone.fill}
                    stroke={slot?.longReads ? STATE.block.strong : tone.stroke}
                    strokeWidth={slot?.longReads ? 2 : 1}
                    strokeDasharray={slot?.longReads ? undefined : tone.dash}
                  />
                  {slot?.version ? (
                    <text
                      x={x + 2 + CELL.w / 2}
                      y={y + CELL.h / 2 + 0.5}
                      fontSize={9}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={tone.ink}
                      className="font-mono"
                    >
                      {`${rowName(slot.version.row)}${slot.version.value}`}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}

/** InnoDB: each row's clustered index record, then its undo records, newest first. */
function Chains({ state }: { state: StageState }) {
  return (
    <>
      {state.rows.map((row, index) => {
        const y = STORE_TOP + 3 + index * CELL.pitch;
        return (
          <g key={row.row}>
            {row.chain.map((version, at) => {
              const tone = TONE[version.kind];
              const x = 8 + at * (CELL.w + 6);
              return (
                <g key={version.trxId}>
                  {at === 1 ? (
                    <path
                      d={`M${x - 6} ${y + CELL.h / 2}H${x}`}
                      stroke={WIRE}
                      strokeWidth={1}
                      strokeDasharray="2 2"
                    />
                  ) : null}
                  {at > 1 ? (
                    <path d={`M${x - 6} ${y + CELL.h / 2}H${x}`} stroke={WIRE} strokeWidth={1} />
                  ) : null}
                  <rect
                    x={x}
                    y={y}
                    width={CELL.w}
                    height={CELL.h}
                    rx={2}
                    fill={tone.fill}
                    stroke={version.longReads ? STATE.block.strong : tone.stroke}
                    strokeWidth={version.longReads ? 2 : 1}
                    strokeDasharray={version.longReads ? undefined : tone.dash}
                  />
                  <text
                    x={x + CELL.w / 2}
                    y={y + CELL.h / 2 + 0.5}
                    fontSize={9}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={tone.ink}
                    className="font-mono"
                  >
                    {`${rowName(row.row)}${version.value}`}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}

/**
 * One run of the model, looping like the card thumbnail with no controls: L's snapshot, W's
 * updates and the cleanup on three lanes, the table (PostgreSQL heap pages or InnoDB undo
 * chains) below, what L and a new transaction read, and the event just run.
 */
export function MvccScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => stageRun(params), [params]);
  const pg = params.db === "postgresql";
  const events = run.events.length;
  const time = useLoopTime(EVENT_MS * events + HOLD_MS, EVENT_MS * events);
  const cursor = Math.min(events, Math.floor(time / EVENT_MS));
  const state = stateAt(run, cursor);
  const span = snapshotSpan(run, cursor);
  const current = cursor > 0 ? run.events[cursor - 1] : undefined;
  const stepX = (at: number) => 64 + (at - 0.5) * (276 / params.ticks);
  const lanes: LaneName[] = params.longTransaction ? ["L", "W", "cleanup"] : ["W", "cleanup"];
  const readsY = STORE_TOP + params.tuplesPerPage * CELL.pitch + 22;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={9} mono>
        {`${pg ? "PostgreSQL" : "InnoDB"}  ${copy.model(params.rows, params.tuplesPerPage)}`}
      </Label>
      {span ? (
        <rect
          x={stepX(span.from) - 11}
          y={LANE_Y.L - 11}
          width={stepX(span.to) - stepX(span.from) + 22}
          height={22}
          rx={11}
          fill={ROLE_FILL.store}
          stroke={GRID}
          strokeWidth={1}
        />
      ) : null}
      {lanes.map((lane) => (
        <TxLane
          key={lane}
          x={8}
          y={LANE_Y[lane]}
          w={336}
          label={lane === "cleanup" ? (pg ? "vacuum" : "purge") : lane}
          chipWidth={lane === "cleanup" ? 48 : 22}
          fontSize={lane === "cleanup" ? 9 : 11}
        />
      ))}
      {run.events.map((event) => {
        const done = event.n <= cursor;
        const held = event.kind === "vacuum" && cleanupHeld(event.state.cleanup);
        return (
          <StepBadge
            key={event.n}
            x={stepX(event.at)}
            y={LANE_Y[event.lane]}
            n={event.n}
            r={event.n === cursor ? 9.5 : 8}
            tone={done ? (held ? "block" : "on") : "idle"}
          />
        );
      })}

      {pg ? <Heap state={state} perPage={params.tuplesPerPage} /> : <Chains state={state} />}
      <ValueLabel
        x={312}
        y={STORE_TOP + 34}
        size={22}
        captionSize={9.5}
        caption={pg ? copy.thumb.pages : copy.hll}
        value={pg ? state.pages : state.historyListLength}
        tone={pg ? (state.held > 0 ? "block" : "on") : state.longOpen ? "block" : "on"}
        anchor="middle"
      />

      <Label x={8} y={readsY} anchor="start" size={9.5} mono>
        {pg
          ? copy.dead(state.dead, state.held)
          : copy.undoCount(
              state.rows.reduce((sum, row) => sum + row.chain.length - 1, 0),
              state.rows.reduce(
                (sum, row) => sum + row.chain.filter((version) => version.kind === "held").length,
                0,
              ),
            )}
      </Label>
      {state.longRead ? (
        <Label x={8} y={readsY + 16} anchor="start" size={9.5} mono tone="block">
          {copy.longRead(
            rowName(0),
            String(state.longRead.value ?? "-"),
            state.longRead.versionsRead,
          )}
        </Label>
      ) : null}
      <Label x={8} y={readsY + 32} anchor="start" size={9.5} mono tone="on">
        {copy.freshRead(
          rowName(0),
          String(state.freshRead.value ?? "-"),
          state.freshRead.versionsRead,
        )}
      </Label>

      {current ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 10}
          anchor="end"
          size={9}
          mono
          tone={current.kind === "vacuum" && cleanupHeld(current.state.cleanup) ? "block" : "on"}
        >
          {caption(current, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
