import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/expand-contract/copy";
import {
  type AppRun,
  BACKFILL,
  BATCHES,
  BUCKET_MS,
  ONE_STEP,
  PHASES,
  SCENE_TIMING,
  type SceneId,
  SLOTS,
  slotsAt,
} from "@/entities/pattern/catalog/expand-contract/simulation";
import {
  APPLIED,
  count,
  FAILED,
  mb,
  timeX,
  VERSION_COLOR,
  VERSION_INK,
  WAITING,
} from "@/entities/pattern/catalog/expand-contract/stage";
import type { VersionId } from "@/snippets/expand-contract/expandContract";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const LANE_X = 50;

type Copy = (typeof COPY)["ko" | "en"];

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

/** Each slot's versions as segments over [fromMs, toMs]. */
function segments(run: AppRun, fromMs: number, toMs: number) {
  const cuts = [
    fromMs,
    ...run.deploys.map((d) => d.atMs).filter((t) => t > fromMs && t < toMs),
    toMs,
  ];
  return Array.from({ length: SLOTS }, (_, slot) =>
    cuts.slice(0, -1).map((start, i) => ({
      start,
      end: cuts[i + 1]!,
      version: slotsAt(run, start)[slot]! as VersionId,
    })),
  );
}

interface Mark {
  readonly atMs: number;
  readonly label: string;
  readonly tone: "fail" | "probe" | "block";
}

/**
 * Four slot lanes coloured by app version, schema changes as dashed marks, and failed requests
 * per 250 ms below, drawn over [fromMs, toMs] up to `progress`.
 */
function AppTimeline({
  copy,
  scene,
  run,
  fromMs,
  toMs,
  marks,
  outcome,
  isFailed,
  progress,
}: {
  copy: Copy;
  scene: SceneId;
  run: AppRun;
  fromMs: number;
  toMs: number;
  marks: readonly Mark[];
  outcome: string;
  isFailed: boolean;
  progress: number;
}) {
  const now = fromMs + progress * (toMs - fromMs);
  const x = (ms: number) => timeX(fromMs, toMs, ms, LANE_X, X1);
  const lanes = segments(run, fromMs, toMs);
  const errY = 112;
  const errH = 22;
  const axisY = errY + errH;
  const laneBottom = 34 + SLOTS * 16 - 2;
  const firstSecond = Math.ceil(fromMs / 1000);
  const seconds = Array.from(
    { length: Math.floor(toMs / 1000) - firstSecond + 1 },
    (_, i) => firstSecond + i,
  );
  const maxReq = Math.max(...run.bucketRequests);
  return (
    <Frame copy={copy} scene={scene} height={174}>
      {marks.map((mark) =>
        now >= mark.atMs ? (
          <g key={mark.label}>
            {/* Two pieces, so the mark skips the row of the failed requests label. */}
            {[
              [30, laneBottom],
              [errY + 2, axisY],
            ].map(([y1, y2]) => (
              <line
                key={y1}
                x1={x(mark.atMs)}
                x2={x(mark.atMs)}
                y1={y1}
                y2={y2}
                stroke={mark.tone === "fail" ? FAILED : mark.tone === "block" ? WAITING : APPLIED}
                strokeWidth={0.9}
                strokeDasharray="3 2"
              />
            ))}
            <Label
              x={x(mark.atMs) + (x(mark.atMs) > X1 - 50 ? -2 : 2)}
              y={25}
              anchor={x(mark.atMs) > X1 - 50 ? "end" : "start"}
              size={8.5}
              mono
              tone={mark.tone}
            >
              {mark.label}
            </Label>
          </g>
        ) : null,
      )}
      {lanes.map((lane, slot) => {
        const y = 34 + slot * 16;
        return (
          <g key={slot}>
            <Label x={X0} y={y + 6} anchor="start" size={8.5} mono tone="on">
              {copy.slot(slot)}
            </Label>
            {lane.map((seg) => {
              if (seg.start > now) return null;
              const x0 = x(seg.start);
              const x1 = x(Math.min(seg.end, now));
              const w = Math.max(0, x1 - x0 - 0.6);
              return (
                <g key={seg.start}>
                  <rect x={x0} y={y} width={w} height={12} fill={VERSION_COLOR[seg.version]} />
                  {w >= 16 ? (
                    <text
                      x={x0 + 3}
                      y={y + 6.5}
                      fontSize={8}
                      dominantBaseline="middle"
                      fill={VERSION_INK[seg.version]}
                      className="font-mono"
                    >
                      {seg.version}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      <Label x={X0} y={errY - 6} anchor="start" size={8.5} mono tone="on">
        {copy.errors}
      </Label>
      {run.bucketRequests.map((requests, i) => {
        const at = i * BUCKET_MS;
        if (at < fromMs || at >= toMs || at > now) return null;
        const errors = run.bucketErrors[i] ?? 0;
        const w = Math.max(1, x(at + BUCKET_MS) - x(at) - 1);
        const h = (requests / maxReq) * errH;
        const eh = (errors / maxReq) * errH;
        return (
          <g key={i}>
            <rect x={x(at)} y={axisY - h} width={w} height={h} fill={GRID} />
            {errors > 0 ? (
              <rect x={x(at)} y={axisY - eh} width={w} height={eh} fill={FAILED} />
            ) : null}
          </g>
        );
      })}
      <line x1={LANE_X} x2={X1} y1={axisY} y2={axisY} stroke={WIRE} strokeWidth={0.8} />
      {seconds.map((s) => (
        <Label key={s} x={x(s * 1000)} y={axisY + 9} size={8.5} mono>
          {copy.axis(s)}
        </Label>
      ))}
      {progress >= 1 ? (
        <Label
          x={X0}
          y={axisY + 28}
          anchor="start"
          size={9}
          mono
          weight={700}
          tone={isFailed ? "fail" : "probe"}
        >
          {outcome}
        </Label>
      ) : null}
    </Frame>
  );
}

const phaseStart = (name: string) => PHASES.phases.find((p) => p.name === name)!.fromMs;
const phaseTotals = (names: readonly string[]) =>
  PHASES.phases
    .filter((p) => names.includes(p.name))
    .reduce((sum, p) => ({ r: sum.r + p.requests, e: sum.e + p.errors }), { r: 0, e: 0 });

function PhaseScene({
  copy,
  scene,
  progress,
}: {
  copy: Copy;
  scene: "expand" | "migrate" | "contract";
  progress: number;
}) {
  const drop = PHASES.migrations.find((m) => m.kind === "contract")!;
  const windows = {
    expand: {
      fromMs: 800,
      toMs: 3_500,
      marks: [{ atMs: phaseStart("expand"), label: copy.marks.expand, tone: "probe" as const }],
      phases: ["expand"],
    },
    migrate: {
      fromMs: 3_600,
      toMs: 7_700,
      marks: [{ atMs: phaseStart("rollback"), label: copy.marks.rollback, tone: "block" as const }],
      phases: ["migrate", "rollback"],
    },
    contract: {
      fromMs: 7_600,
      toMs: 11_200,
      marks: [{ atMs: drop.atMs, label: copy.marks.drop, tone: "probe" as const }],
      phases: ["contract"],
    },
  }[scene];
  const totals = phaseTotals(windows.phases);
  return (
    <AppTimeline
      copy={copy}
      scene={scene}
      run={PHASES}
      fromMs={windows.fromMs}
      toMs={windows.toMs}
      marks={windows.marks}
      outcome={copy.failedOf(count(totals.e), count(totals.r))}
      isFailed={totals.e > 0}
      progress={progress}
    />
  );
}

function OneStepScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rename = ONE_STEP.migrations[0]!;
  return (
    <AppTimeline
      copy={copy}
      scene="one-step"
      run={ONE_STEP}
      fromMs={0}
      toMs={8_000}
      marks={[{ atMs: rename.atMs, label: copy.marks.rename, tone: "fail" }]}
      outcome={copy.failedOf(count(ONE_STEP.errors), count(ONE_STEP.requests))}
      isFailed={ONE_STEP.errors > 0}
      progress={progress}
    />
  );
}

/* ---------- Chapter 3: when the backfill runs ---------- */

const CELL_COLS = 36;
const CELL = 7;

function MismatchCells({ y, n, shown }: { y: number; n: number; shown: number }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <rect
          key={i}
          x={X0 + (i % CELL_COLS) * (CELL + 1.3)}
          y={y + Math.floor(i / CELL_COLS) * (CELL + 1.3)}
          width={CELL}
          height={CELL}
          fill={i < shown ? FAILED : PAPER}
          stroke={i < shown ? "none" : FAINT}
          strokeWidth={0.5}
        />
      ))}
    </g>
  );
}

function SlotChips({ x, slots }: { x: number; slots: readonly VersionId[] }) {
  return (
    <g>
      {slots.map((version, i) => (
        <g key={i}>
          <rect x={x + i * 22} y={0} width={20} height={12} fill={VERSION_COLOR[version]} />
          <text
            x={x + i * 22 + 10}
            y={6.5}
            fontSize={8}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={VERSION_INK[version]}
            className="font-mono"
          >
            {version}
          </text>
        </g>
      ))}
    </g>
  );
}

function BackfillScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { late, early } = BACKFILL;
  const afterN = early.after.empty + early.after.differ;
  const rolloutN = early.afterRollout.empty + early.afterRollout.differ;
  const shownEarly =
    progress < 0.35
      ? 0
      : progress < 0.65
        ? afterN
        : Math.round(afterN + (rolloutN - afterN) * Math.min(1, (progress - 0.65) / 0.3));
  return (
    <Frame copy={copy} scene="backfill" height={166}>
      <Label x={X0} y={30} anchor="start" size={9} mono tone="on">
        {copy.backfillRows.late}
      </Label>
      <g transform="translate(0 36)">
        <SlotChips x={X0} slots={late.slots} />
      </g>
      {progress >= 0.35 ? (
        <Label x={110} y={42} anchor="start" size={9} mono weight={700} tone="probe">
          {`${copy.rightAfter}: ${copy.mismatch(late.after.empty, late.after.differ)}`}
        </Label>
      ) : null}
      <line x1={X0} x2={X1} y1={60} y2={60} stroke={GRID} strokeWidth={0.6} />
      <Label x={X0} y={74} anchor="start" size={9} mono tone="on">
        {copy.backfillRows.early}
      </Label>
      <g transform="translate(0 80)">
        <SlotChips x={X0} slots={early.slots} />
      </g>
      {progress >= 0.35 ? (
        <Label x={110} y={86} anchor="start" size={9} mono weight={700} tone="fail">
          {`${copy.rightAfter}: ${copy.mismatch(early.after.empty, early.after.differ)}`}
        </Label>
      ) : null}
      {progress >= 0.95 ? (
        <Label x={110} y={100} anchor="start" size={9} mono weight={700} tone="fail">
          {`${copy.afterRollout}: ${copy.mismatch(early.afterRollout.empty, early.afterRollout.differ)}`}
        </Label>
      ) : null}
      <MismatchCells y={112} n={rolloutN} shown={shownEarly} />
    </Frame>
  );
}

/* ---------- Chapter 4: batch size ---------- */

const BATCH_ROW = 42;

function BatchScene({ copy, progress }: { copy: Copy; progress: number }) {
  const maxTotal = Math.max(...BATCHES.map((b) => b.totalMs));
  const scale = (ms: number) => (ms / maxTotal) * (X1 - X0);
  return (
    <Frame copy={copy} scene="batch" height={26 + BATCHES.length * BATCH_ROW}>
      {BATCHES.map((batch, index) => {
        const y = 30 + index * BATCH_ROW;
        const grown = Math.min(1, progress / 0.85);
        const w = scale(batch.totalMs) * grown;
        const longest = Math.min(w, scale(batch.maxBatchMs));
        const isSlow = batch.over100 > 0;
        return (
          <g key={batch.size}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {copy.batchRow(count(batch.size), count(batch.batches))}
            </Label>
            <rect x={X0} y={y + 6} width={w} height={9} fill={APPLIED} opacity={0.25} />
            <rect x={X0} y={y + 6} width={longest} height={9} fill={isSlow ? WAITING : APPLIED} />
            {progress >= 1 ? (
              <Label
                x={X0}
                y={y + 24}
                anchor="start"
                size={8.5}
                mono
                weight={700}
                tone={isSlow ? "block" : "probe"}
              >
                {copy.batchOutcome(
                  count(batch.totalMs),
                  batch.maxBatchMs.toFixed(0),
                  batch.over100,
                  mb(batch.lagBytes),
                )}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ExpandContractScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "one-step") return <OneStepScene copy={copy} progress={progress} />;
  if (scene === "backfill") return <BackfillScene copy={copy} progress={progress} />;
  if (scene === "batch") return <BatchScene copy={copy} progress={progress} />;
  return <PhaseScene copy={copy} scene={scene} progress={progress} />;
}
