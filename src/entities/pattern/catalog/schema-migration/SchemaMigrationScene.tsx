import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/schema-migration/copy";
import {
  BUCKET_MS,
  CHECKSUM,
  DDL_AT,
  type DdlRun,
  INDEX,
  LEDGER,
  type LedgerRun,
  LONG_TX,
  QUEUE,
  REWRITE,
  SCENE_TIMING,
  type SceneId,
  TIMEOUT,
  VERSIONS,
} from "@/entities/pattern/catalog/schema-migration/simulation";
import {
  APPLIED,
  count,
  FAILED,
  latencyHeight,
  timeX,
  WAITING,
} from "@/entities/pattern/catalog/schema-migration/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, MUTED, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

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

/** Time axis with second ticks below `y`. */
function Axis({ copy, y, endMs }: { copy: Copy; y: number; endMs: number }) {
  const seconds = Array.from({ length: Math.floor(endMs / 1000) + 1 }, (_, s) => s);
  return (
    <g>
      <line x1={X0} x2={X1} y1={y} y2={y} stroke={WIRE} strokeWidth={0.8} />
      {seconds.map((s) => (
        <Label key={s} x={timeX(endMs, s * 1000, X0, X1)} y={y + 9} size={8.5} mono>
          {copy.axis(s)}
        </Label>
      ))}
    </g>
  );
}

/**
 * The slowest request due in each 100 ms bucket as a bar on a log scale, drawn up to `now`. A
 * dashed line marks 100 ms.
 */
function LatencyStrip({
  y,
  height,
  buckets,
  endMs,
  now,
  color,
  offset = 0,
}: {
  y: number;
  height: number;
  buckets: readonly number[];
  endMs: number;
  now: number;
  color: (ms: number) => string;
  offset?: number;
}) {
  const step = ((X1 - X0) * BUCKET_MS) / endMs;
  const base = y + height;
  const slowY = base - latencyHeight(100, height);
  return (
    <g>
      <line
        x1={X0}
        x2={X1}
        y1={slowY}
        y2={slowY}
        stroke={GRID}
        strokeWidth={0.6}
        strokeDasharray="2 2"
      />
      {buckets.map((ms, index) => {
        if (index * BUCKET_MS > now) return null;
        const h = Math.max(0.8, latencyHeight(ms, height));
        const w = Math.max(0.8, step / 2 - 0.4);
        return (
          <rect
            key={index}
            x={timeX(endMs, index * BUCKET_MS, X0, X1) + offset * (w + 0.4)}
            y={base - h}
            width={w}
            height={h}
            fill={color(ms)}
          />
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.6} />
    </g>
  );
}

const slowColor = (ms: number) => (ms > 100 ? WAITING : FAINT);
const maxOf = (run: DdlRun) =>
  run.readBuckets.map((ms, i) => Math.max(ms, run.writeBuckets[i] ?? 0));

/* ---------- Chapter 1: the ledger ---------- */

const FILES = ["V1__create_accounts", "V2__add_display_name", "V3__add_plan"] as const;

function LedgerScene({ copy, progress }: { copy: Copy; progress: number }) {
  const applied = Math.min(3, Math.floor((progress / 0.6) * 3 + 0.0001));
  const isEdited = progress >= 0.7;
  const fileX = X0;
  const ledgerX = 196;
  return (
    <Frame copy={copy} scene="ledger" height={150}>
      <Label x={fileX} y={30} anchor="start" size={9} mono>
        {copy.files}
      </Label>
      <Label x={ledgerX} y={30} anchor="start" size={9} mono>
        {copy.ledger}
      </Label>
      {FILES.map((file, index) => {
        const isApplied = index < applied;
        return (
          <g key={file}>
            <rect
              x={fileX}
              y={40 + index * 24}
              width={150}
              height={18}
              rx={2}
              fill={PAPER}
              stroke={isApplied ? GRID : INK}
              strokeWidth={0.8}
            />
            <Label
              x={fileX + 6}
              y={49 + index * 24}
              anchor="start"
              size={9}
              mono
              tone={isApplied ? "idle" : "on"}
            >
              {`${file}.sql`}
            </Label>
            <rect
              x={ledgerX}
              y={40 + index * 24}
              width={148}
              height={18}
              rx={2}
              fill={isApplied ? ROLE_FILL.store : PAPER}
              stroke={isApplied ? APPLIED : GRID}
              strokeWidth={0.8}
            />
            {isApplied ? (
              <Label x={ledgerX + 6} y={49 + index * 24} anchor="start" size={9} mono tone="probe">
                {`${index + 1} | ${file.split("__")[1]}`}
              </Label>
            ) : null}
          </g>
        );
      })}
      {isEdited ? (
        <g>
          <rect
            x={fileX}
            y={116}
            width={150}
            height={18}
            rx={2}
            fill={PAPER}
            stroke={FAILED}
            strokeWidth={1}
          />
          <Label x={fileX + 6} y={125} anchor="start" size={9} mono tone="fail">
            {copy.edited}
          </Label>
        </g>
      ) : null}
      {progress >= 1 ? (
        <Label x={X1} y={125} anchor="end" size={9} mono weight={700} tone="fail">
          {copy.refused(CHECKSUM.replace("refusing to migrate: ", ""))}
        </Label>
      ) : null}
    </Frame>
  );
}

/* ---------- Chapter 2: a failure halfway ---------- */

function LedgerColumn({
  copy,
  x,
  name,
  run,
  progress,
}: {
  copy: Copy;
  x: number;
  name: string;
  run: LedgerRun;
  progress: number;
}) {
  const isKept = run.columnsAfterFailure.includes("plan");
  const shown = Math.floor(progress * 6.01);
  const line = (index: number, y: number, text: string, tone: "on" | "fail" | "probe" | "block") =>
    index < shown ? (
      <Label x={x} y={y} anchor="start" size={8.5} mono tone={tone}>
        {text}
      </Label>
    ) : null;
  const [s1 = "", s2 = "", s3 = ""] = copy.failure.steps;
  const rerunOk = run.fixedFailed === "none";
  return (
    <g>
      <Label x={x} y={30} anchor="start" size={9.5} mono weight={700} tone="on">
        {name}
      </Label>
      {line(0, 46, `${s1}  ${copy.failure.applied}`, "on")}
      {line(1, 60, `${s2}  ${copy.failure.stepError}`, "fail")}
      {line(
        2,
        74,
        `${s3}  ${isKept ? copy.failure.kept : copy.failure.rolledBack}`,
        isKept ? "block" : "probe",
      )}
      {line(3, 92, copy.failure.columns, "on")}
      {line(3, 104, run.columnsAfterFailure.join(","), isKept ? "block" : "probe")}
      {line(4, 120, copy.failure.ledger(run.ledgerAfterFailure), "on")}
      {line(5, 136, copy.failure.rerun, "on")}
      {line(
        5,
        148,
        rerunOk ? copy.failure.applied : run.fixedFailed.replace(/^V3 statement 1: /, ""),
        rerunOk ? "probe" : "fail",
      )}
    </g>
  );
}

function FailureScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Frame copy={copy} scene="failure" height={160}>
      <LedgerColumn
        copy={copy}
        x={X0}
        name={`PostgreSQL ${VERSIONS.pg}`}
        run={LEDGER.pg}
        progress={progress}
      />
      <line x1={174} x2={174} y1={24} y2={152} stroke={GRID} strokeWidth={0.6} />
      <LedgerColumn
        copy={copy}
        x={182}
        name={`MySQL ${VERSIONS.mysql}`}
        run={LEDGER.mysql}
        progress={progress}
      />
    </Frame>
  );
}

/* ---------- Chapter 3: which DDL rewrites ---------- */

const REWRITE_ROW = 46;
const REWRITE_END = 3_300;

function RewriteScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * REWRITE_END;
  const axisY = 26 + REWRITE.length * REWRITE_ROW;
  return (
    <Frame copy={copy} scene="rewrite" height={axisY + 16}>
      {REWRITE.map((run, index) => {
        const y = 28 + index * REWRITE_ROW;
        const ddlX0 = timeX(REWRITE_END, DDL_AT, X0, X1);
        const ddlX1 = timeX(REWRITE_END, Math.min(now, run.endMs), X0, X1);
        const isDone = now >= run.endMs;
        return (
          <g key={run.run}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {copy.rows[run.run]}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={!run.isOk ? "fail" : run.rewrote ? "block" : "probe"}
              >
                {run.isOk
                  ? copy.rewriteOutcome(run.ddlMs, run.over100, run.rewrote)
                  : copy.nullError}
              </Label>
            ) : null}
            {now >= DDL_AT ? (
              <rect
                x={ddlX0}
                y={y + 8}
                width={Math.max(1.5, ddlX1 - ddlX0)}
                height={24}
                fill={!run.isOk && isDone ? FAILED : run.rewrote ? WAITING : APPLIED}
                opacity={0.18}
              />
            ) : null}
            <LatencyStrip
              y={y + 8}
              height={24}
              buckets={maxOf(run)}
              endMs={REWRITE_END}
              now={now}
              color={slowColor}
            />
          </g>
        );
      })}
      <Axis copy={copy} y={axisY} endMs={REWRITE_END} />
    </Frame>
  );
}

/* ---------- Chapters 4 and 5: the lock queue ---------- */

const LOCK_END = 4_800;

function LockScene({
  copy,
  scene,
  run,
  attempts,
  outcome,
  progress,
}: {
  copy: Copy;
  scene: SceneId;
  run: DdlRun;
  attempts: readonly { startMs: number; endMs: number; isOk: boolean }[];
  outcome: string;
  progress: number;
}) {
  const now = progress * LOCK_END;
  const x = (ms: number) => timeX(LOCK_END, ms, X0, X1);
  const txEnd = Math.min(now, LONG_TX.commitMs);
  return (
    <Frame copy={copy} scene={scene} height={164}>
      <Label x={X0} y={30} anchor="start" size={9} mono tone="on">
        {copy.lanes.longTx}
      </Label>
      {now >= LONG_TX.beginMs ? (
        <rect
          x={x(LONG_TX.beginMs)}
          y={36}
          width={Math.max(1, x(txEnd) - x(LONG_TX.beginMs))}
          height={8}
          rx={2}
          fill={MUTED}
        />
      ) : null}
      <Label x={X0} y={56} anchor="start" size={9} mono tone="on">
        {copy.lanes.alter}
      </Label>
      {attempts.map((attempt) => {
        if (now < attempt.startMs) return null;
        const end = Math.min(now, attempt.endMs);
        const isOver = now >= attempt.endMs;
        return (
          <g key={attempt.startMs}>
            <rect
              x={x(attempt.startMs)}
              y={62}
              width={Math.max(1.5, x(end) - x(attempt.startMs))}
              height={8}
              rx={1}
              fill={attempt.isOk && attempt.endMs - attempt.startMs < 50 ? APPLIED : WAITING}
            />
            {isOver && attempt.isOk ? (
              <rect x={x(attempt.endMs)} y={60} width={3} height={12} fill={APPLIED} />
            ) : null}
            {isOver && !attempt.isOk ? (
              <line
                x1={x(attempt.endMs) + 1}
                x2={x(attempt.endMs) + 1}
                y1={60}
                y2={72}
                stroke={FAILED}
                strokeWidth={1.4}
              />
            ) : null}
          </g>
        );
      })}
      <Label x={X0} y={84} anchor="start" size={9} mono tone="on">
        {copy.lanes.requests}
      </Label>
      <Label x={X1} y={84} anchor="end" size={8.5} mono>
        {copy.slowLine}
      </Label>
      <LatencyStrip
        y={92}
        height={36}
        buckets={maxOf(run)}
        endMs={LOCK_END}
        now={now}
        color={slowColor}
      />
      <Axis copy={copy} y={134} endMs={LOCK_END} />
      {progress >= 1 ? (
        <Label x={X0} y={157} anchor="start" size={9} mono weight={700} tone="block">
          {outcome}
        </Label>
      ) : null}
    </Frame>
  );
}

/* ---------- Chapter 6: indexes ---------- */

const INDEX_END = 2_300;

function IndexScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * INDEX_END;
  const rows = [
    { label: copy.indexRows.plain, run: INDEX.plain },
    { label: copy.indexRows.concurrent, run: INDEX.concurrent },
  ];
  const axisY = 26 + rows.length * 50 + 4;
  return (
    <Frame copy={copy} scene="index" height={axisY + 30}>
      {rows.map(({ label, run }, index) => {
        const y = 30 + index * 50;
        const ddlX0 = timeX(INDEX_END, DDL_AT, X0, X1);
        const ddlX1 = timeX(INDEX_END, Math.min(now, run.endMs), X0, X1);
        return (
          <g key={run.run}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {label}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={run.writesOver100 > 0 ? "block" : "probe"}
              >
                {copy.indexOutcome(run.ddlMs, run.writesOver100, run.readsOver100)}
              </Label>
            ) : null}
            {now >= DDL_AT ? (
              <rect
                x={ddlX0}
                y={y + 8}
                width={Math.max(1.5, ddlX1 - ddlX0)}
                height={28}
                fill={APPLIED}
                opacity={0.14}
              />
            ) : null}
            <LatencyStrip
              y={y + 8}
              height={28}
              buckets={run.readBuckets}
              endMs={INDEX_END}
              now={now}
              color={() => FAINT}
            />
            <LatencyStrip
              y={y + 8}
              height={28}
              buckets={run.writeBuckets}
              endMs={INDEX_END}
              now={now}
              color={(ms) => (ms > 100 ? WAITING : INK)}
              offset={1}
            />
          </g>
        );
      })}
      <Axis copy={copy} y={axisY} endMs={INDEX_END} />
      {[
        { color: FAINT, text: copy.legend.read },
        { color: INK, text: copy.legend.write },
        { color: APPLIED, text: copy.legend.ddl, opacity: 0.3 },
      ].map((item, index) => (
        <g key={item.text}>
          <rect
            x={X0 + index * 70}
            y={axisY + 18}
            width={6}
            height={6}
            fill={item.color}
            opacity={item.opacity ?? 1}
          />
          <Label x={X0 + index * 70 + 10} y={axisY + 21} anchor="start" size={8.5} mono>
            {item.text}
          </Label>
        </g>
      ))}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function SchemaMigrationScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "ledger") return <LedgerScene copy={copy} progress={progress} />;
  if (scene === "failure") return <FailureScene copy={copy} progress={progress} />;
  if (scene === "rewrite") return <RewriteScene copy={copy} progress={progress} />;
  if (scene === "queue")
    return (
      <LockScene
        copy={copy}
        scene="queue"
        run={QUEUE}
        attempts={[{ startMs: DDL_AT, endMs: QUEUE.endMs, isOk: true }]}
        outcome={copy.queueOutcome(count(QUEUE.over100), count(QUEUE.requests), count(QUEUE.maxMs))}
        progress={progress}
      />
    );
  if (scene === "timeout")
    return (
      <LockScene
        copy={copy}
        scene="timeout"
        run={TIMEOUT}
        attempts={TIMEOUT.attempts}
        outcome={copy.timeoutOutcome(TIMEOUT.attempts.length, TIMEOUT.maxMs)}
        progress={progress}
      />
    );
  return <IndexScene copy={copy} progress={progress} />;
}
