import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/write-ahead-log/copy";
import {
  PAGES,
  simulate,
  type Frame,
  type Outcome,
  type SimulationParams,
} from "@/entities/pattern/catalog/write-ahead-log/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const STEP_MS = 700;
const HOLD_MS = 2_000;
const ROW_Y = { memory: 46, disk: 96, log: 146 } as const;
const PAGE_X = (index: number) => 112 + index * 58;
const CELL = { w: 48, h: 24 } as const;
const CHIP = { x: (index: number) => 92 + index * 42, w: 38, h: 20 } as const;

const OUTCOME_TONE: Record<Outcome, Tone> = {
  "half-applied": "fail",
  recovered: "on",
  lost: "fail",
};

function caption(frame: Frame, scenario: SimulationParams["scenario"], copy: Copy): string {
  const action = frame.action;
  if (!action) return "";
  switch (action.kind) {
    case "update":
      return copy.step.update(action.tx, action.page, action.value);
    case "commit":
      return scenario === "in-place"
        ? copy.step.commitInPlace(action.tx)
        : scenario === "async"
          ? copy.step.commitAsync(action.tx)
          : copy.step.commitSync(action.tx);
    case "write-page":
      return copy.step.writePage(action.page);
    case "walwriter":
      return copy.step.walwriter;
    case "checkpoint":
      return copy.step.checkpoint;
    case "crash":
      return copy.step.crash;
    case "recover":
      return scenario === "in-place"
        ? copy.step.recoverNone
        : copy.step.recover(frame.replayed ?? 0);
  }
}

function Cell({
  x,
  y,
  text,
  tone,
  dashed,
}: {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly tone: "plain" | "dirty" | "new";
  readonly dashed?: boolean;
}) {
  const fill = tone === "dirty" ? STATE.block.soft : tone === "new" ? STATE.probe.soft : PAPER;
  const stroke = dashed ? WIRE : tone === "dirty" ? STATE.block.strong : INK;
  return (
    <g>
      <rect
        x={x - CELL.w / 2}
        y={y - CELL.h / 2}
        width={CELL.w}
        height={CELL.h}
        rx={4}
        fill={dashed ? "none" : fill}
        stroke={stroke}
        strokeWidth={1.2}
        strokeDasharray={dashed ? "3 2" : undefined}
      />
      <Label x={x} y={y + 0.5} size={10.5} weight={600} tone={dashed ? "idle" : "on"} mono>
        {text}
      </Label>
    </g>
  );
}

/**
 * One fixed run of the model, looping with no controls: the pages in memory, the same pages in
 * the data file, and the WAL records (solid once flushed, dashed while only in memory), then the
 * crash and recovery.
 */
export function WriteAheadLogScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(params), [params]);
  const last = run.frames.length - 1;
  const time = useLoopTime(STEP_MS * last + HOLD_MS, STEP_MS * last);
  const cursor = Math.min(last, Math.floor(time / STEP_MS));
  const frame = run.frames[cursor] as Frame;
  const useLog = params.scenario !== "in-place";
  const done = cursor === last;
  const recovering = frame.action?.kind === "recover";
  const redoIndex = frame.log.records.findIndex((record) => record.lsn >= frame.redoFrom);
  const text = caption(frame, params.scenario, copy);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={9} mono>
        {copy.mode[params.scenario]}
      </Label>
      <Label x={8} y={ROW_Y.memory} anchor="start" size={10}>
        {copy.memory}
      </Label>
      <Label x={8} y={ROW_Y.disk} anchor="start" size={10}>
        {copy.disk}
      </Label>
      {useLog ? (
        <Label x={8} y={ROW_Y.log} anchor="start" size={10}>
          {copy.log}
        </Label>
      ) : null}
      <path
        d={`M8 ${(ROW_Y.memory + ROW_Y.disk) / 2}H${WIDTH - 8}`}
        stroke={GRID}
        strokeWidth={1}
        strokeDasharray="4 3"
      />

      {PAGES.map((page, index) => {
        const inMemory = frame.memory[page];
        const onDisk = frame.disk[page];
        return (
          <g key={page}>
            <Cell
              x={PAGE_X(index)}
              y={ROW_Y.memory}
              text={inMemory ? `${page}=${inMemory.value}` : page}
              tone={inMemory?.dirty ? "dirty" : "plain"}
              dashed={!inMemory}
            />
            <Cell
              x={PAGE_X(index)}
              y={ROW_Y.disk}
              text={`${page}=${onDisk?.value ?? 0}`}
              tone={recovering && (onDisk?.value ?? 0) !== 0 ? "new" : "plain"}
            />
          </g>
        );
      })}
      {frame.crashed ? (
        <Label x={WIDTH - 8} y={ROW_Y.memory} anchor="end" size={9.5} tone="fail">
          {copy.lost}
        </Label>
      ) : null}

      {useLog
        ? frame.log.records.map((record, index) => {
            const flushed = record.lsn <= frame.log.flushed;
            return (
              <g key={record.lsn}>
                <rect
                  x={CHIP.x(index) - CHIP.w / 2}
                  y={ROW_Y.log - CHIP.h / 2}
                  width={CHIP.w}
                  height={CHIP.h}
                  rx={3}
                  fill={flushed ? PAPER : STATE.block.soft}
                  stroke={flushed ? INK : STATE.block.strong}
                  strokeWidth={1.1}
                  strokeDasharray={flushed ? undefined : "3 2"}
                />
                <Label x={CHIP.x(index)} y={ROW_Y.log + 0.5} size={8.5} tone="on" mono>
                  {record.kind === "update" ? `${record.page}=${record.value}` : `${record.tx} OK`}
                </Label>
              </g>
            );
          })
        : null}
      {useLog && frame.redoFrom > 0 && redoIndex >= 0 ? (
        <g>
          <path
            d={`M${CHIP.x(redoIndex) - CHIP.w / 2 - 3} ${ROW_Y.log - 16}V${ROW_Y.log + 14}`}
            stroke={STATE.probe.strong}
            strokeWidth={1.6}
          />
          <Label x={CHIP.x(redoIndex) - CHIP.w / 2 - 3} y={ROW_Y.log - 22} size={8.5} tone="probe">
            {copy.redoFrom}
          </Label>
        </g>
      ) : null}
      <Label x={8} y={190} anchor="start" size={9.5} mono>
        {`${copy.acked}: ${frame.acknowledged.join(", ") || "-"}`}
      </Label>
      {done ? (
        <Label
          x={WIDTH - 8}
          y={206}
          anchor="end"
          size={11}
          weight={650}
          tone={OUTCOME_TONE[run.outcome]}
        >
          {run.outcome === "lost" ? copy.outcome.lost(run.lost.length) : copy.outcome[run.outcome]}
        </Label>
      ) : null}
      {text ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 12}
          anchor="end"
          size={9.5}
          mono
          tone={frame.action?.kind === "crash" ? "fail" : "on"}
        >
          {text}
        </Label>
      ) : null}
    </Diagram>
  );
}
