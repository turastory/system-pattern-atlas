import { COPY } from "@/entities/pattern/catalog/active-passive/copy";
import { RECORDED } from "@/entities/pattern/catalog/active-passive/recordedRuns";
import {
  BAR_SCENE_MS,
  failoverOf,
  outcomeOf,
  STANDBY_KINDS,
  TIMELINE_FROM,
  TIMELINE_KIND,
  TIMELINE_SLOW,
  timelineAt,
  timelineEnd,
  type FailoverRun,
  type SceneId,
  type StandbyKind,
} from "@/entities/pattern/catalog/active-passive/simulation";
import {
  barWidth,
  probeTone,
  seconds,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/active-passive/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const NW = 92;
const NH = 34;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_600;
const RUNS: Readonly<Record<StandbyKind, FailoverRun>> = {
  cold: failoverOf(RECORDED, "cold"),
  warm: failoverOf(RECORDED, "warm"),
  hot: failoverOf(RECORDED, "hot"),
};

type Copy = (typeof COPY)[keyof typeof COPY];

const sceneLength = (scene: SceneId): number =>
  scene === "loss" || scene === "capacity"
    ? BAR_SCENE_MS
    : (timelineEnd(RUNS[TIMELINE_KIND[scene]]) - TIMELINE_FROM) * TIMELINE_SLOW;

/** One chapter's scene: a recorded failover timeline, or bars comparing the three recordings. */
export function ActivePassiveScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = sceneLength(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const ms = Math.min(time, length);
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "loss" ? (
        <LossView grow={ms / length} copy={copy} />
      ) : scene === "capacity" ? (
        <CapacityView grow={ms / length} copy={copy} />
      ) : (
        <TimelineView
          run={RUNS[TIMELINE_KIND[scene]]}
          at={TIMELINE_FROM + ms / TIMELINE_SLOW}
          copy={copy}
        />
      )}
      {ended ? (
        <Label
          x={342}
          y={232}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "took-over" || outcome === "detected" ? "block" : "fail"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Recorded failover timeline ---------- */

const PRIMARY: Point = [70, 86];
const STANDBY: Point = [282, 86];
const APP: Point = [176, 146];
const STRIP_Y = 196;

function TimelineView({
  run,
  at,
  copy,
}: {
  readonly run: FailoverRun;
  readonly at: number;
  readonly copy: Copy;
}) {
  const state = timelineAt(run, at);
  const cold = run.kind === "cold";
  const strip: Strip = { x: 30, w: 296, from: TIMELINE_FROM, to: timelineEnd(run) };
  const standbyLabel = cold ? (state.promoted ? copy.restored : copy.backup) : copy.standby;
  const times = [
    state.detected ? copy.detected(seconds(run.detectedAt)) : null,
    state.promoted ? (cold ? copy.restoredAt : copy.promoted)(seconds(run.promotedAt)) : null,
    state.writing ? copy.firstWrite(seconds(run.firstWriteAt)) : null,
  ];
  const caption =
    cold && (state.step === "detected" || state.step === "promoted")
      ? copy.coldSteps[state.step]
      : copy.steps[state.step];
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.kindLine(copy.kinds[run.kind], run.standbyCpus)}
      </Label>
      {times.map((text, index) =>
        text ? (
          <Label
            key={index}
            x={342}
            y={16 + index * 16}
            anchor="end"
            size={10}
            mono
            tone={index === 2 ? "on" : "idle"}
          >
            {text}
          </Label>
        ) : null,
      )}
      {cold ? null : (
        <Lane
          points={[
            [PRIMARY[0] + NW / 2, PRIMARY[1]],
            [STANDBY[0] - NW / 2, STANDBY[1]],
          ]}
          tone={state.primaryDown ? "idle" : "on"}
          weight={1.2}
          dashed
        />
      )}
      <Lane
        points={[
          [APP[0] - 24, APP[1] - 14],
          [PRIMARY[0] + NW / 2 - 8, PRIMARY[1] + NH / 2],
        ]}
        tone={state.primaryDown ? "fail" : "on"}
        weight={1.4}
        dashed={state.primaryDown}
      />
      <Lane
        points={[
          [APP[0] + 24, APP[1] - 14],
          [STANDBY[0] - NW / 2 + 8, STANDBY[1] + NH / 2],
        ]}
        tone={state.writing ? "on" : "idle"}
        weight={1.4}
        dashed={!state.writing}
      />
      <Node
        x={PRIMARY[0]}
        y={PRIMARY[1]}
        w={NW}
        h={NH}
        radius={6}
        role="store"
        label={copy.primary}
        fontSize={11}
        {...(state.primaryDown ? { tone: "fail" as const } : {})}
      />
      <Node
        x={STANDBY[0]}
        y={STANDBY[1]}
        w={NW}
        h={NH}
        radius={6}
        role="store"
        label={standbyLabel}
        fontSize={11}
      />
      {cold && state.writing && run.lost > 0 ? (
        <Label x={STANDBY[0] + 8} y={STANDBY[1] + 32} size={11} weight={700} tone="fail">
          {copy.lost(run.lost)}
        </Label>
      ) : null}
      <Node
        x={APP[0]}
        y={APP[1]}
        w={56}
        h={28}
        radius={8}
        role="client"
        label={copy.app}
        fontSize={10}
      />
      <Label x={10} y={STRIP_Y - 16} anchor="start" size={9} mono>
        {copy.probes}
      </Label>
      <line
        x1={strip.x}
        x2={strip.x + strip.w}
        y1={STRIP_Y}
        y2={STRIP_Y}
        stroke={GRID}
        strokeWidth={1}
      />
      <line
        x1={stripX(strip, 0)}
        x2={stripX(strip, 0)}
        y1={STRIP_Y - 7}
        y2={STRIP_Y + 7}
        stroke={toneColor("fail")}
        strokeWidth={1.4}
      />
      {state.probes
        .filter((probe) => probe.at >= TIMELINE_FROM)
        .map((probe) => (
          <circle
            key={probe.at}
            cx={stripX(strip, probe.at)}
            cy={STRIP_Y}
            r={4}
            fill={toneColor(probeTone(probe))}
          />
        ))}
      {[run.promotedAt, run.firstWriteAt]
        .filter((mark) => at >= mark)
        .map((mark) => (
          <rect
            key={mark}
            x={stripX(strip, mark) - 1}
            y={STRIP_Y - 6}
            width={2}
            height={12}
            fill={toneColor("on")}
          />
        ))}
      <line
        x1={stripX(strip, at)}
        x2={stripX(strip, at)}
        y1={STRIP_Y - 8}
        y2={STRIP_Y + 8}
        stroke={FAINT}
        strokeWidth={0.8}
      />
      {[strip.from, 0, strip.to].map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={STRIP_Y + 16}
          anchor={index === 0 ? "start" : index === 2 ? "end" : "middle"}
          size={8}
          mono
        >
          {`${(tick / 1000).toFixed(1)}s`}
        </Label>
      ))}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- Loss per standby kind ---------- */

const BAR_X = 64;
const BAR_W = 180;

function LossView({ grow, copy }: { readonly grow: number; readonly copy: Copy }) {
  const max = Math.max(...STANDBY_KINDS.map((kind) => RUNS[kind].acked));
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.lossHeader}
      </Label>
      {STANDBY_KINDS.map((kind, index) => {
        const run = RUNS[kind];
        const y = 66 + index * 54;
        const shown = Math.round(run.lost * Math.min(1, grow));
        return (
          <g key={kind}>
            <Label x={10} y={y} anchor="start" size={11} weight={600} tone="on">
              {copy.kinds[kind]}
            </Label>
            <rect
              x={BAR_X}
              y={y - 7}
              width={barWidth(run.acked, max, BAR_W, 1)}
              height={14}
              fill={GRID}
            />
            <rect
              x={BAR_X}
              y={y - 7}
              width={barWidth(run.lost, max, BAR_W, grow)}
              height={14}
              fill={toneColor("fail")}
            />
            <Label x={342} y={y} anchor="end" size={10} mono tone={run.lost > 0 ? "fail" : "on"}>
              {copy.lossRow(shown, run.acked)}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/* ---------- Throughput before and after ---------- */

function CapacityView({ grow, copy }: { readonly grow: number; readonly copy: Copy }) {
  const kinds = ["warm", "hot"] as const;
  const max = Math.max(...kinds.flatMap((kind) => [RUNS[kind].tpsBefore, RUNS[kind].tpsAfter]));
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.tpsHeader}
      </Label>
      {kinds.map((kind, index) => {
        const run = RUNS[kind];
        const y = 62 + index * 84;
        const short = run.tpsAfter < run.tpsBefore * 0.8;
        return (
          <g key={kind}>
            <Label x={10} y={y - 18} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.kindLine(copy.kinds[kind], run.standbyCpus)}
            </Label>
            {(
              [
                [copy.before, run.tpsBefore, "on", y],
                [copy.after, run.tpsAfter, short ? "fail" : "on", y + 22],
              ] as const
            ).map(([label, value, tone, rowY]) => (
              <g key={label}>
                <Label x={BAR_X + 26} y={rowY} anchor="end" size={9}>
                  {label}
                </Label>
                <rect
                  x={BAR_X + 32}
                  y={rowY - 6}
                  width={barWidth(value, max, BAR_W - 20, grow)}
                  height={12}
                  fill={toneColor(tone)}
                />
                <Label x={342} y={rowY} anchor="end" size={10} mono tone={tone}>
                  {String(Math.round(value * Math.min(1, grow)))}
                </Label>
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
}
