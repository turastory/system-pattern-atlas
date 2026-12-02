import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/optimistic-locking/copy";
import {
  committedVersion,
  findRun,
  simulate,
  stepView,
  type ContentionParams,
  type RunKey,
  type Strategy,
  type StrategyRun,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import {
  axisEndMs,
  axisTicks,
  captionStatement,
  countsAt,
  longestWaitAt,
  progressAt,
  recordedNote,
  recordedOutcome,
  recordedWait,
  rowAt,
  runEndMs,
  uncommittedWrite,
  type RecordedNote,
  type RecordedSession,
} from "@/entities/pattern/catalog/optimistic-locking/stage";
import type { StoryScene } from "@/entities/pattern/catalog/optimistic-locking/story";
import { VERIFIED } from "@/entities/pattern/catalog/optimistic-locking/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, WIRE } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;

/* ---------- A recorded run, step by step ---------- */

const RECORDED_HEIGHT = 250;
const LANE_Y: Record<RecordedSession, number> = { T1: 56, T2: 122 };
const stepX = (n: number) => 52 + (n - 1) * 26;
const STEP_MS = 560;
const HOLD_MS = 2_000;

function noteText(note: RecordedNote, copy: Copy): string {
  switch (note.kind) {
    case "version":
      return `v${note.version}`;
    case "rows":
      return copy.story.rows(note.affected);
    case "wait":
      return copy.story.wait;
    case "error":
      return note.code;
  }
}

function RecordedScene({ runKey }: { readonly runKey: RunKey }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => findRun(VERIFIED, runKey), [runKey]);
  const steps = run.steps.length;
  const time = useLoopTime(STEP_MS * steps + HOLD_MS, STEP_MS * steps);
  const cursor = Math.min(steps, Math.floor(time / STEP_MS));
  const progress = cursor < steps ? time / STEP_MS - cursor : 0;
  const ended = cursor >= steps;
  const wait = recordedWait(run, cursor, progress);
  const waiting = run.steps.find(
    (step, index) => stepView(step, index, cursor).kind === "waiting",
  )?.session;
  const pending = uncommittedWrite(run, cursor);
  const version = committedVersion(run, cursor);
  const current = cursor > 0 ? run.steps[cursor - 1] : undefined;
  const retryFrom = run.steps.findIndex((step) => step.action.startsWith("retry")) + 1;
  const outcome = recordedOutcome(run);
  const image = VERIFIED.versions[runKey.db]?.image.split(":")[1] ?? "";

  return (
    <Diagram width={WIDTH} height={RECORDED_HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {`${copy.story.databases[runKey.db]} ${image}  ${runKey.isolation}`}
      </Label>

      {(["T1", "T2"] as const).map((session) => (
        <TxLane
          key={session}
          x={8}
          y={LANE_Y[session]}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={12}
          tone={waiting === session ? "block" : undefined}
        />
      ))}
      {retryFrom > 0 && cursor >= retryFrom ? (
        <g>
          <path
            d={`M${stepX(retryFrom) - 9} ${LANE_Y.T2 - 20}V${LANE_Y.T2 - 24}H${stepX(steps) + 9}V${LANE_Y.T2 - 20}`}
            fill="none"
            stroke={WIRE}
            strokeWidth={1}
          />
          <Label x={(stepX(retryFrom) + stepX(steps)) / 2} y={LANE_Y.T2 - 33} size={10}>
            {copy.story.retry}
          </Label>
        </g>
      ) : null}
      {wait ? (
        <Lane
          points={[
            [stepX(wait.from), LANE_Y[wait.session]],
            [stepX(wait.to), LANE_Y[wait.session]],
          ]}
          tone="block"
          weight={5}
          arrow={false}
        />
      ) : null}
      {run.steps.map((step, index) => {
        const view = stepView(step, index, cursor);
        const note = recordedNote(step, view);
        const y = LANE_Y[step.session as RecordedSession];
        const tone =
          view.kind === "pending" || view.kind === "skipped"
            ? "idle"
            : view.kind === "done"
              ? note?.kind === "rows" && note.affected === 0
                ? "block"
                : "on"
              : "block";
        return (
          <g key={index}>
            <StepBadge
              x={stepX(index + 1)}
              y={y}
              n={index + 1}
              r={index + 1 === cursor ? 10.5 : 9}
              tone={tone}
            />
            {note ? (
              <Label
                x={stepX(index + 1)}
                y={y + 22}
                size={9.5}
                mono
                tone={
                  note.kind === "error" ||
                  note.kind === "wait" ||
                  (note.kind === "rows" && note.affected === 0)
                    ? "block"
                    : "on"
                }
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={8} y={168} anchor="start" size={10.5} mono weight={600}>
        {copy.story.record}
      </Label>
      <rect x={8} y={178} width={96} height={36} rx={4} fill={PAPER} stroke={WIRE} />
      <text
        x={20}
        y={196.5}
        fontSize={10}
        dominantBaseline="middle"
        fill={INK}
        className="font-mono"
      >
        {copy.story.version}
      </text>
      <text
        x={92}
        y={197}
        fontSize={18}
        fontWeight={700}
        textAnchor="end"
        dominantBaseline="middle"
        fill={INK}
        className="font-mono tabular-nums"
      >
        {version}
      </text>
      {pending ? (
        <g>
          <rect
            x={114}
            y={186}
            width={150}
            height={20}
            rx={3}
            fill={PAPER}
            stroke={INK}
            strokeWidth={0.9}
            strokeDasharray="3 2"
          />
          <Label x={189} y={196.5} size={9.5} mono tone="on">
            {copy.story.uncommitted(pending.session, pending.version)}
          </Label>
        </g>
      ) : null}

      {ended ? (
        <Label x={WIDTH - 8} y={237} anchor="end" size={11} weight={700} tone="block">
          {outcome.kind === "zero-rows"
            ? copy.story.zeroRows(outcome.waitedMs, outcome.version)
            : copy.story.serialization(outcome.code, outcome.version)}
        </Label>
      ) : current ? (
        <Label x={WIDTH - 8} y={237} anchor="end" size={9.5} mono tone="on">
          {`${current.session} ${captionStatement(current)}`}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- One run of the contention model ---------- */

const PLAY_MS = 5_000;
const MODEL_HOLD_MS = 2_400;

function Rows({
  run,
  now,
  scale,
  top,
  pitch,
  h,
  copy,
  labels,
}: {
  readonly run: StrategyRun;
  readonly now: number;
  readonly scale: TimeScale;
  readonly top: number;
  readonly pitch: number;
  readonly h: number;
  readonly copy: Copy;
  readonly labels: boolean;
}) {
  return (
    <>
      {run.arrivals.map((_, writer) => {
        const row = rowAt(run, writer, now);
        const y = top + writer * pitch;
        return (
          <g key={writer}>
            {labels ? (
              <Label x={8} y={y} anchor="start" size={9} mono>
                {copy.writer(writer)}
              </Label>
            ) : null}
            <TimeRow
              scale={scale}
              y={y}
              h={h}
              spans={row.spans}
              marks={row.marks}
              end={labels && row.end?.kind === "commit" ? `v${row.end.version}` : undefined}
              endSize={9}
            />
          </g>
        );
      })}
    </>
  );
}

function ModelScene({
  params,
  lanes,
}: {
  readonly params: ContentionParams;
  readonly lanes: readonly Strategy[];
}) {
  const copy = COPY[useLocale()];
  const runs = useMemo(() => simulate(params), [params]);
  const shown = lanes.map((strategy) => runs[strategy]);
  const endMs = Math.max(...shown.map(runEndMs));
  const axisMs = Math.max(...shown.map(axisEndMs));
  const time = useLoopTime(PLAY_MS + MODEL_HOLD_MS, PLAY_MS);
  const now = (Math.min(time, PLAY_MS) / PLAY_MS) * endMs;
  const ended = time >= PLAY_MS;
  const optimistic = runs.optimistic;
  const counts = countsAt(optimistic, now);
  const progress = progressAt(optimistic, now);
  const two = lanes.length > 1;
  const scale: TimeScale = { x: two ? 18 : 34, w: two ? 256 : 248, maxMs: axisMs };
  const pitch = two ? 6 : 15;
  const h = two ? 4 : 7;
  const optimisticTop = 40;
  const pessimisticTop = optimisticTop + params.writers * pitch + 26;
  const axisY = (two ? pessimisticTop : optimisticTop) + params.writers * pitch + 2;
  const height = axisY + 54;
  const gaveUp = optimistic.events.filter((event) => event.kind === "give-up" && event.t <= now);

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.story.model(params.writers, params.thinkMs, params.arrivalSpreadMs)}
      </Label>
      <Label x={8} y={optimisticTop - 14} anchor="start" size={9.5} mono weight={600}>
        {copy.thumb.optimistic}
      </Label>
      <Rows
        run={optimistic}
        now={now}
        scale={scale}
        top={optimisticTop}
        pitch={pitch}
        h={h}
        copy={copy}
        labels={!two}
      />
      <ValueLabel
        x={318}
        y={optimisticTop + 26}
        size={20}
        captionSize={9.5}
        caption={copy.story.conflicts}
        value={counts.conflicts}
        sub={gaveUp.length > 0 ? copy.story.gaveUp(gaveUp.length) : undefined}
        subTone="fail"
        tone={counts.conflicts > 0 ? "block" : "on"}
      />
      {two ? (
        <>
          <Label x={8} y={pessimisticTop - 14} anchor="start" size={9.5} mono weight={600}>
            {copy.thumb.pessimistic}
          </Label>
          <Rows
            run={runs.pessimistic}
            now={now}
            scale={scale}
            top={pessimisticTop}
            pitch={pitch}
            h={h}
            copy={copy}
            labels={false}
          />
          <ValueLabel
            x={318}
            y={pessimisticTop + 26}
            size={16}
            captionSize={9.5}
            caption={copy.story.longestWait}
            value={`${Math.round(longestWaitAt(runs.pessimistic, now))}ms`}
            tone="block"
          />
        </>
      ) : null}
      <TimeAxis scale={scale} y={axisY} ticks={axisTicks(axisMs)} size={9} />

      {ended ? (
        <Label
          x={WIDTH - 8}
          y={height - 12}
          anchor="end"
          size={11}
          weight={700}
          tone={counts.conflicts > 0 ? "block" : "on"}
        >
          {copy.story.modelEnd(counts.conflicts, gaveUp.length)}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={height - 12} anchor="end" size={10} mono tone="on">
          {copy.story.progress(progress.commits, params.writers, progress.backingOff)}
        </Label>
      )}
    </Diagram>
  );
}

/** One chapter's loop: a recorded run replayed step by step, or one model run. No controls. */
export function OptimisticLockingScene({ scene }: { readonly scene: StoryScene }) {
  return scene.kind === "recorded" ? (
    <RecordedScene runKey={scene.run} />
  ) : (
    <ModelScene params={scene.params} lanes={scene.lanes} />
  );
}
