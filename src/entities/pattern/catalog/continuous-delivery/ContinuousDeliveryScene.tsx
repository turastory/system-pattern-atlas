import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/continuous-delivery/copy";
import {
  ARTIFACT,
  BATCH1,
  BATCH10,
  type DigestRow,
  FLAKY,
  LEAD,
  RECORDED_SUMMARY,
  type RecordedRun,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/continuous-delivery/simulation";
import {
  FAILED,
  IDLE,
  PASSED,
  seconds,
  shortDigest,
  timeX,
  WAITING,
} from "@/entities/pattern/catalog/continuous-delivery/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { PAPER, WIRE } from "@/shared/sim/palette";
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

/** The stages of one run that started before `now`, each cut at `now`. */
function RunBar({
  run,
  y,
  h,
  now,
  x,
  color,
}: {
  run: RecordedRun;
  y: number;
  h: number;
  now: number;
  x: (ms: number) => number;
  color?: string;
}) {
  return (
    <g>
      {run.stages.map((s) => {
        if (s.startMs > now) return null;
        const x0 = x(s.startMs);
        const x1 = x(Math.min(s.endMs, now));
        return (
          <rect
            key={s.stage}
            x={x0}
            y={y}
            width={Math.max(0.8, x1 - x0 - 0.6)}
            height={h}
            fill={s.isOk ? (color ?? PASSED) : FAILED}
          />
        );
      })}
    </g>
  );
}

function Axis({
  copy,
  y,
  endMs,
  ticks,
  x,
}: {
  copy: Copy;
  y: number;
  endMs: number;
  ticks: readonly number[];
  x: (ms: number) => number;
}) {
  return (
    <g>
      <line x1={x(0)} x2={x(endMs)} y1={y} y2={y} stroke={WIRE} strokeWidth={0.8} />
      {ticks.map((s) => (
        <Label key={s} x={x(s * 1000)} y={y + 10} size={8.5} mono>
          {copy.axis(s)}
        </Label>
      ))}
    </g>
  );
}

const CHIP_PITCH = (X1 - X0) / 10;

/** Chapter 1: ten changes in one release; it fails, git bisect finds c7, the rest go out late. */
function BatchScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { release, fix, bisect } = BATCH10;
  const startMs = release.commitMs;
  const endMs = fix.stages.at(-1)!.endMs;
  const now = startMs + progress * (endMs - startMs);
  const x = (ms: number) => timeX(endMs - startMs, ms - startMs, X0, X1);
  const failedAt = release.stages.at(-1)!.endMs;
  const testedAt = (index: number) =>
    bisect.startMs + ((index + 1) / (bisect.tested.length + 1)) * bisect.ms;
  const isShipped = now >= endMs;
  const bisectEnd = bisect.startMs + bisect.ms;
  return (
    <Frame copy={copy} scene="batch" height={124}>
      {Array.from({ length: 10 }, (_, index) => {
        const change = `c${index + 1}`;
        const order = bisect.tested.findIndex((t) => t.change === change);
        const tested = order >= 0 && now >= testedAt(order) ? bisect.tested[order]! : null;
        const isCulprit = change === bisect.culprit && now >= bisectEnd;
        let fill = PAPER;
        if (now >= failedAt) fill = WAITING;
        if (tested) fill = tested.isGood ? PASSED : FAILED;
        if (isCulprit) fill = FAILED;
        if (isShipped && change !== bisect.culprit) fill = PASSED;
        const cx = X0 + index * CHIP_PITCH;
        return (
          <g key={change}>
            <rect
              x={cx + 1}
              y={22}
              width={CHIP_PITCH - 4}
              height={15}
              rx={2}
              fill={fill}
              stroke={fill === PAPER ? IDLE : "none"}
              strokeWidth={0.8}
            />
            <Label
              x={cx + (CHIP_PITCH - 2) / 2}
              y={29.5}
              size={8.5}
              mono
              tone={fill === PAPER ? "idle" : "on"}
            >
              <tspan fill={fill === PAPER ? undefined : PAPER}>{change}</tspan>
            </Label>
            {tested ? (
              <Label
                x={cx + (CHIP_PITCH - 2) / 2}
                y={45}
                size={8}
                mono
                tone={tested.isGood ? "probe" : "fail"}
              >
                {order + 1}
              </Label>
            ) : null}
          </g>
        );
      })}
      {now >= release.stages[0]!.startMs ? (
        <Label x={x(release.stages[0]!.startMs)} y={60} anchor="start" size={9} mono tone="fail">
          {copy.batch.release}
        </Label>
      ) : null}
      <RunBar run={release} y={66} h={12} now={now} x={x} />
      {now >= bisect.startMs ? (
        <g>
          <rect
            x={x(bisect.startMs)}
            y={66}
            width={Math.max(0.8, x(Math.min(now, bisectEnd)) - x(bisect.startMs) - 0.6)}
            height={12}
            fill={WAITING}
          />
          <Label x={x(bisect.startMs)} y={60} anchor="start" size={9} mono tone="block">
            {copy.batch.bisect(bisect.steps)}
          </Label>
        </g>
      ) : null}
      <RunBar run={fix} y={66} h={12} now={now} x={x} />
      {now >= fix.stages[0]!.startMs ? (
        <Label x={X1} y={60} anchor="end" size={9} mono tone="probe">
          {copy.batch.fix}
        </Label>
      ) : null}
      <Axis
        copy={copy}
        y={82}
        endMs={endMs - startMs}
        ticks={[0, 5, 10]}
        x={(ms) => timeX(endMs - startMs, ms, X0, X1)}
      />
      {progress >= 1 ? (
        <Label x={X1} y={112} anchor="end" size={9} mono weight={700} tone="block">
          {copy.batch.outcome(bisect.steps, fix.changes.length, seconds(BATCH10.leadMs))}
        </Label>
      ) : null}
    </Frame>
  );
}

const LEAD_END = 2_000;
const LEAD_X1 = 296;

/** Chapter 2: five changes through the six stages, each row on the same 2 s axis. */
function PipelineScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * LEAD_END;
  const x = (ms: number) => timeX(LEAD_END, ms, X0, LEAD_X1);
  const last = LEAD.at(-1)!;
  const leads = LEAD.map((run) => run.leadMs!).sort((a, b) => a - b);
  const median = leads[Math.floor(leads.length / 2)]!;
  const labelsY = 30 + LEAD.length * 16 + 6;
  return (
    <Frame copy={copy} scene="pipeline" height={labelsY + 58}>
      {LEAD.map((run, index) => {
        const y = 24 + index * 16;
        return (
          <g key={run.sha}>
            <RunBar run={run} y={y} h={11} now={now} x={x} />
            {now >= run.leadMs! ? (
              <Label x={X1} y={y + 5.5} anchor="end" size={9} mono tone="probe">
                {copy.leadTotal(seconds(run.leadMs!))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {last.stages.map((s, index) => (
        <Label
          key={s.stage}
          x={(x(s.startMs) + x(s.endMs)) / 2}
          y={labelsY + (index % 3) * 14}
          size={8.5}
          mono
        >
          {copy.stage[s.stage]}
        </Label>
      ))}
      {progress >= 1 ? (
        <Label x={X0} y={labelsY + 48} anchor="start" size={9} mono weight={700} tone="probe">
          {copy.leadOutcome(seconds(median))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: the same ten changes one per release and as one batch, on one time axis. */
function SmallScene({ copy, progress }: { copy: Copy; progress: number }) {
  const endMs = BATCH1.at(-1)!.stages.at(-1)!.endMs;
  const now = progress * endMs;
  const x = (ms: number) => timeX(endMs, ms, X0, X1);
  const c7 = BATCH1.find((run) => !run.isOk)!;
  const { release, fix, bisect } = BATCH10;
  const tenStart = release.commitMs;
  // The batch case has its own clock; both start at their first commit.
  const xt = (ms: number) => x(ms - tenStart);
  const shiftedNow = now + tenStart;
  const fixEnd = fix.stages.at(-1)!.endMs;
  return (
    <Frame copy={copy} scene="small" height={132}>
      <Label x={X0} y={28} anchor="start" size={9.5} mono tone="on">
        {copy.small.one}
      </Label>
      {progress >= 1 ? (
        <Label x={X1} y={28} anchor="end" size={9} mono weight={700} tone="probe">
          {copy.small.outcome(seconds(RECORDED_SUMMARY.batch1.medianLeadTimeMs!), 1)}
        </Label>
      ) : null}
      {BATCH1.map((run) => (
        <g key={run.label}>
          <RunBar run={run} y={36} h={12} now={now} x={x} />
          {run.isOk && now >= run.stages.at(-1)!.endMs ? (
            <line
              x1={x(run.stages.at(-1)!.endMs) - 0.5}
              x2={x(run.stages.at(-1)!.endMs) - 0.5}
              y1={50}
              y2={55}
              stroke={PASSED}
              strokeWidth={1}
            />
          ) : null}
        </g>
      ))}
      {now >= c7.stages.at(-1)!.endMs ? (
        <Label x={x(c7.commitMs) + 3} y={63} anchor="start" size={8.5} mono tone="fail">
          c7
        </Label>
      ) : null}
      <Label x={X0} y={80} anchor="start" size={9.5} mono tone="on">
        {copy.small.ten}
      </Label>
      {progress >= 1 ? (
        <Label x={X1} y={80} anchor="end" size={9} mono weight={700} tone="block">
          {copy.small.outcome(seconds(BATCH10.leadMs), BATCH10.heldBack)}
        </Label>
      ) : null}
      <RunBar run={release} y={88} h={12} now={shiftedNow} x={xt} />
      {shiftedNow >= bisect.startMs ? (
        <rect
          x={xt(bisect.startMs)}
          y={88}
          width={Math.max(
            0.8,
            xt(Math.min(shiftedNow, bisect.startMs + bisect.ms)) - xt(bisect.startMs) - 0.6,
          )}
          height={12}
          fill={WAITING}
        />
      ) : null}
      <RunBar run={fix} y={88} h={12} now={shiftedNow} x={xt} />
      {shiftedNow >= fixEnd ? (
        <line
          x1={xt(fixEnd) - 0.5}
          x2={xt(fixEnd) - 0.5}
          y1={102}
          y2={107}
          stroke={PASSED}
          strokeWidth={1}
        />
      ) : null}
      <Axis copy={copy} y={112} endMs={endMs} ticks={[0, 10, 20]} x={x} />
    </Frame>
  );
}

const DIGEST_COLS = { build: 166, stage: 232, prod: 298 } as const;

/** Chapter 4: the digest each strategy deployed to stage and prod. */
function ArtifactScene({ copy, progress }: { copy: Copy; progress: number }) {
  const tested = ARTIFACT.rows[0].build!;
  const shown = (col: keyof typeof DIGEST_COLS) =>
    progress >= { build: 0.1, stage: 0.4, prod: 0.7 }[col];
  const cell = (row: DigestRow, col: keyof typeof DIGEST_COLS, y: number) => {
    const value = row[col];
    if (!shown(col) || value === null) return null;
    return (
      <Label
        x={DIGEST_COLS[col]}
        y={y}
        anchor="start"
        size={9}
        mono
        weight={700}
        tone={value === tested ? "probe" : "block"}
      >
        {shortDigest(value)}
      </Label>
    );
  };
  return (
    <Frame copy={copy} scene="artifact" height={140}>
      {(["build", "stage", "prod"] as const).map((col) => (
        <Label key={col} x={DIGEST_COLS[col]} y={30} anchor="start" size={9} mono>
          {copy.artifact.columns[col]}
        </Label>
      ))}
      <line x1={X0} x2={X1} y1={38} y2={38} stroke={WIRE} strokeWidth={0.6} />
      {ARTIFACT.rows.map((row, index) => {
        const y = 50 + index * 19;
        return (
          <g key={row.run}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {copy.artifact.rows[row.run]}
            </Label>
            {cell(row, "build", y)}
            {cell(row, "stage", y)}
            {cell(row, "prod", y)}
          </g>
        );
      })}
      {progress >= 1 ? (
        <Label x={X0} y={130} anchor="start" size={9} mono weight={700} tone="fail">
          {copy.artifact.refused}
        </Label>
      ) : null}
    </Frame>
  );
}

const CELL_PITCH = (X1 - X0) / 20;

/** Chapter 5: twenty changes with each integration test; red marks a run that failed. */
function FlakyScene({ copy, progress }: { copy: Copy; progress: number }) {
  const endMs = Math.max(...FLAKY.map((c) => c.wallMs));
  const now = progress * endMs;
  return (
    <Frame copy={copy} scene="flaky" height={100}>
      {FLAKY.map((c, row) => {
        const y = 28 + row * 40;
        const red = c.runs.filter((run) => !run.isOk).length;
        // Group the runs per change in order: f1's attempts, then f2's, and so on.
        let next = 0;
        const perChange = c.attempts.map((n) => {
          const runs = c.runs.slice(next, next + n);
          next += n;
          return runs;
        });
        return (
          <g key={c.wait}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
              {c.wait === "sleep" ? copy.flaky.sleep : copy.flaky.poll}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={red > 0 ? "block" : "probe"}
              >
                {copy.flaky.outcome(c.runs.length, red, seconds(c.wallMs))}
              </Label>
            ) : null}
            {perChange.map((runs, index) => {
              const cx = X0 + index * CELL_PITCH;
              const failed = runs.filter(
                (run) => !run.isOk && run.stages.at(-1)!.endMs <= now,
              ).length;
              const done = runs.at(-1)!.stages.at(-1)!.endMs <= now;
              return (
                <g key={index}>
                  <rect
                    x={cx + 1}
                    y={y + 8}
                    width={CELL_PITCH - 3}
                    height={14}
                    fill={done ? PASSED : PAPER}
                    stroke={done ? "none" : IDLE}
                    strokeWidth={0.6}
                  />
                  {failed > 0 ? (
                    <rect x={cx + 1} y={y + 8} width={CELL_PITCH - 3} height={5} fill={FAILED} />
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ContinuousDeliveryScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "batch") return <BatchScene copy={copy} progress={progress} />;
  if (scene === "pipeline") return <PipelineScene copy={copy} progress={progress} />;
  if (scene === "small") return <SmallScene copy={copy} progress={progress} />;
  if (scene === "artifact") return <ArtifactScene copy={copy} progress={progress} />;
  return <FlakyScene copy={copy} progress={progress} />;
}
