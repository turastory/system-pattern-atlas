import { COPY } from "@/entities/pattern/catalog/liveness-readiness/copy";
import { RECORDED } from "@/entities/pattern/catalog/liveness-readiness/recordedRuns";
import {
  caseOf,
  depBackAt,
  endpointsAt,
  modelDecisions,
  outcomeOf,
  restartsOf,
  stateAt,
  type CaseId,
  type RecordedCase,
  type SceneId,
} from "@/entities/pattern/catalog/liveness-readiness/simulation";
import {
  seconds,
  shown,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/liveness-readiness/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

const HANG = caseOf(RECORDED, "live-hang");
const BLIP = caseOf(RECORDED, "ready-blip");
const NO_STARTUP = caseOf(RECORDED, "slow-nostartup");
const STARTUP = caseOf(RECORDED, "slow-startup");
const LIVE_DEP = caseOf(RECORDED, "live-dep");
const READY_DEP = caseOf(RECORDED, "ready-dep");
const DEP_BACK = depBackAt(RECORDED);
/** Restart decisions of the entry's kubelet model, per case: where a container's bar ends. */
const KILLS = new Map(
  [HANG, BLIP, NO_STARTUP, STARTUP].map((rc) => [
    rc.case,
    modelDecisions(rc, rc.case as CaseId).filter((decision) => decision.decision === "restart"),
  ]),
);

/** Recorded windows (ms) and how much slower (below 1: faster) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  hang: { from: 14_000, to: 24_000, slow: 0.7 },
  blip: { from: 14_000, to: 29_000, slow: 0.5 },
  startup: { from: 0, to: 64_000, slow: 0.11 },
  dependency: { from: -4_000, to: 48_000, slow: 0.14 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded k3s run replayed on time strips. */
export function LivenessReadinessScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "hang" ? (
        <HangView at={at} copy={copy} />
      ) : scene === "blip" ? (
        <BlipView at={at} copy={copy} />
      ) : scene === "startup" ? (
        <StartupView at={at} copy={copy} />
      ) : (
        <DependencyView at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "restarted-for-nothing" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Shared marks ---------- */

function Probes({
  rc,
  path,
  strip,
  y,
  now,
}: {
  readonly rc: RecordedCase;
  readonly path: number;
  readonly strip: Strip;
  readonly y: number;
  readonly now: number;
}) {
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
      {shown(
        rc.probes.filter((probe) => probe[2] === path),
        strip,
        now,
      ).map((probe) => (
        <circle
          key={`${probe[0]}-${probe[1]}`}
          cx={stripX(strip, probe[0])}
          cy={y}
          r={3}
          fill={probe[3] === 200 ? toneColor("on") : "none"}
          stroke={toneColor(probe[3] === 200 ? "on" : "fail")}
          strokeWidth={1.4}
        />
      ))}
    </g>
  );
}

function Tick({
  strip,
  at,
  y,
  tone,
  half = 9,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
  readonly tone: "fail" | "block" | "on";
  readonly half?: number;
}) {
  const x = stripX(strip, at);
  return (
    <line x1={x} x2={x} y1={y - half} y2={y + half} stroke={toneColor(tone)} strokeWidth={1.8} />
  );
}

/** The current time, drawn only over the plotted bands so it never crosses a label. */
function Cursor({
  strip,
  at,
  spans,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly spans: readonly (readonly [number, number])[];
}) {
  const x = stripX(strip, at);
  return (
    <g>
      {spans.map(([from, to]) => (
        <line key={from} x1={x} x2={x} y1={from} y2={to} stroke={FAINT} strokeWidth={0.8} />
      ))}
    </g>
  );
}

function Axis({
  strip,
  y,
  ticks,
}: {
  readonly strip: Strip;
  readonly y: number;
  readonly ticks: readonly number[];
}) {
  return (
    <g>
      {ticks.map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={y}
          anchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}
          size={8}
          mono
        >
          {`${Math.round(tick / 1000)}s`}
        </Label>
      ))}
    </g>
  );
}

/** Container lifetimes of one pod as bars, from each start to the next. */
function Lifetimes({
  rc,
  pod,
  strip,
  y,
  now,
}: {
  readonly rc: RecordedCase;
  readonly pod: number;
  readonly strip: Strip;
  readonly y: number;
  readonly now: number;
}) {
  const starts = rc.starts.filter((start) => start[1] === pod).map((start) => start[0]);
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
      {starts
        .filter((start) => start <= now)
        .map((start, index) => {
          const kill = KILLS.get(rc.case)?.find(
            (decision) => decision.pod === pod && decision.at > start,
          )?.at;
          const end = Math.min(now, starts[index + 1] ?? Infinity, kill ?? Infinity, strip.to);
          if (end < strip.from) return null;
          const x1 = stripX(strip, Math.max(start, strip.from));
          return (
            <g key={start}>
              <rect
                x={x1}
                y={y - 5}
                width={Math.max(0.5, stripX(strip, end) - x1)}
                height={10}
                rx={2}
                fill={toneColor("on")}
                opacity={0.45}
              />
              {start >= strip.from && index > 0 ? (
                <Tick strip={strip} at={start} y={y} tone="block" half={8} />
              ) : null}
            </g>
          );
        })}
    </g>
  );
}

const restartsBy = (rc: RecordedCase, now: number, pod = 0) =>
  rc.starts.filter((start) => start[1] === pod && start[0] <= now).length - 1;

/* ---------- Hang: liveness restarts the container ---------- */

function HangView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 92, w: 236, ...WINDOWS.hang };
  const firstHang = HANG.probes.find((probe) => probe[3] === 0)?.[0] ?? 0;
  const restart = HANG.starts.find((start) => start[0] > firstHang)?.[0] ?? 0;
  const caption =
    at >= restart
      ? copy.hangSteps.restarted
      : at >= firstHang
        ? copy.hangSteps.hung
        : copy.hangSteps.passing;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup(1, 3)}
      </Label>
      <Label x={10} y={72} anchor="start" size={10} mono tone="on">
        /livez
      </Label>
      <Probes rc={HANG} path={0} strip={strip} y={72} now={at} />
      <Label x={10} y={112} anchor="start" size={10} mono tone="on">
        /readyz
      </Label>
      <Probes rc={HANG} path={1} strip={strip} y={112} now={at} />
      <Label x={10} y={152} anchor="start" size={10} tone="on">
        {copy.container}
      </Label>
      <Lifetimes rc={HANG} pod={0} strip={strip} y={152} now={at} />
      <Label x={328} y={174} anchor="end" size={10} mono tone={at >= restart ? "block" : "idle"}>
        {copy.restarts(Math.max(0, restartsBy(HANG, at)))}
      </Label>
      {at >= restart ? (
        <Label x={stripX(strip, restart) - 4} y={174} anchor="end" size={9} mono tone="block">
          {seconds(restart)}
        </Label>
      ) : null}
      <Cursor strip={strip} at={at} spans={[[60, 164]]} />
      <Axis strip={strip} y={194} ticks={[strip.from, strip.to]} />
      <Label x={10} y={216} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- Blip: readiness takes the pod out of the Service ---------- */

function BlipView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 92, w: 236, ...WINDOWS.blip };
  const firstFail =
    BLIP.probes.find((probe) => probe[2] === 1 && probe[0] > 10_000 && probe[3] !== 200)?.[0] ?? 0;
  const out = stateAt(BLIP, 0, false, 10_000) ?? 0;
  const back = stateAt(BLIP, 0, true, out) ?? 0;
  const caption =
    at >= back
      ? copy.blipSteps.back
      : at >= out
        ? copy.blipSteps.out
        : at >= firstFail
          ? copy.blipSteps.failing
          : copy.blipSteps.passing;
  const segments = [
    { from: strip.from, to: out, inside: true },
    { from: out, to: back, inside: false },
    { from: back, to: strip.to, inside: true },
  ];
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup(1, 3)}
      </Label>
      <Label x={10} y={72} anchor="start" size={10} mono tone="on">
        /readyz
      </Label>
      <Probes rc={BLIP} path={1} strip={strip} y={72} now={at} />
      <Label x={10} y={112} anchor="start" size={10} tone="on">
        {copy.endpoint}
      </Label>
      {segments
        .filter((segment) => segment.from <= at)
        .map((segment) => (
          <rect
            key={segment.from}
            x={stripX(strip, segment.from)}
            y={107}
            width={Math.max(
              0.5,
              stripX(strip, Math.min(segment.to, at)) - stripX(strip, segment.from),
            )}
            height={10}
            fill={toneColor(segment.inside ? "on" : "block")}
            opacity={segment.inside ? 0.45 : 0.9}
          />
        ))}
      {at >= out ? (
        <Label x={stripX(strip, out)} y={132} anchor="middle" size={9} mono tone="block">
          {seconds(out)}
        </Label>
      ) : null}
      <Label x={10} y={152} anchor="start" size={10} tone="on">
        {copy.container}
      </Label>
      <Lifetimes rc={BLIP} pod={0} strip={strip} y={152} now={at} />
      <Label x={328} y={174} anchor="end" size={10} mono>
        {copy.restarts(Math.max(0, restartsBy(BLIP, at)))}
      </Label>
      <Cursor
        strip={strip}
        at={at}
        spans={[
          [60, 118],
          [142, 164],
        ]}
      />
      <Axis strip={strip} y={194} ticks={[strip.from, strip.to]} />
      <Label x={10} y={216} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- Startup: a slow start with and without a startup probe ---------- */

function StartupView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.startup };
  const rows = [
    { rc: NO_STARTUP, y: 84, withProbe: false },
    { rc: STARTUP, y: 160, withProbe: true },
  ];
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.startNeeds}
      </Label>
      <Label x={10} y={30} anchor="start" size={9} mono>
        {`livenessProbe ${copy.setup(2, 3).replace("timeoutSeconds 1, ", "")}`}
      </Label>
      {rows.map(({ rc, y, withProbe }) => {
        const readyAt = stateAt(rc, 0, true);
        return (
          <g key={rc.case}>
            <Label x={30} y={y - 22} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.startupRow(withProbe)}
            </Label>
            <Label
              x={326}
              y={y - 22}
              anchor="end"
              size={9}
              mono
              tone={restartsOf(rc)[0] ? "fail" : "on"}
            >
              {copy.restarts(Math.max(0, restartsBy(rc, at)))}
            </Label>
            <Lifetimes rc={rc} pod={0} strip={strip} y={y} now={at} />
            {readyAt !== null && at >= readyAt ? (
              <>
                <Tick strip={strip} at={readyAt} y={y} tone="on" half={10} />
                <Label
                  x={stripX(strip, readyAt) + 4}
                  y={y + 20}
                  anchor="start"
                  size={9}
                  mono
                  tone="on"
                >
                  {copy.readyAt(seconds(readyAt))}
                </Label>
              </>
            ) : null}
            {readyAt === null && at >= strip.to ? (
              <Label x={326} y={y + 20} anchor="end" size={9} mono tone="fail">
                {copy.neverReady}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Cursor strip={strip} at={at} spans={rows.map(({ y }) => [y - 11, y + 10] as const)} />
      <Axis strip={strip} y={196} ticks={[strip.from, 30_000, strip.to]} />
    </g>
  );
}

/* ---------- Dependency: liveness that checks a shared dependency ---------- */

const READY_MAX = 3;

function DependencyView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.dependency };
  const rows = [
    { rc: LIVE_DEP, y: 104 },
    { rc: READY_DEP, y: 172 },
  ];
  const plotY = (y: number, ready: number) => y + 12 - (ready / READY_MAX) * 24;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.depLane}
      </Label>
      <rect x={strip.x} y={26} width={strip.w} height={8} fill={toneColor("on")} opacity={0.3} />
      {at >= 0 ? (
        <rect
          x={stripX(strip, 0)}
          y={26}
          width={Math.max(0.5, stripX(strip, Math.min(at, DEP_BACK)) - stripX(strip, 0))}
          height={8}
          fill={toneColor("fail")}
        />
      ) : null}
      {at >= 0 ? (
        <Label x={stripX(strip, 0) + 4} y={46} anchor="start" size={9} mono tone="fail">
          {`${copy.depDown} 0s`}
        </Label>
      ) : null}
      {at >= DEP_BACK ? (
        <Label x={stripX(strip, DEP_BACK)} y={46} anchor="middle" size={9} mono tone="on">
          {seconds(DEP_BACK)}
        </Label>
      ) : null}
      {rows.map(({ rc, y }) => {
        const points: string[] = [];
        let ready = endpointsAt(rc, strip.from);
        points.push(`${stripX(strip, strip.from)},${plotY(y, ready)}`);
        for (const [time, count] of rc.endpoints) {
          if (time <= strip.from || time > at) continue;
          points.push(`${stripX(strip, time)},${plotY(y, ready)}`);
          ready = count;
          points.push(`${stripX(strip, time)},${plotY(y, ready)}`);
        }
        points.push(`${stripX(strip, Math.min(at, strip.to))},${plotY(y, ready)}`);
        const restartsSoFar = rc.starts.filter((start) => start[0] >= 0 && start[0] <= at);
        return (
          <g key={rc.case}>
            <Label x={30} y={y - 26} anchor="start" size={10} weight={600} tone="on">
              {copy.depRow(rc.case)}
            </Label>
            <Label
              x={326}
              y={y - 26}
              anchor="end"
              size={9}
              mono
              tone={restartsSoFar.length > 0 ? "fail" : "on"}
            >
              {copy.restartsTotal(restartsSoFar.length, rc.pods)}
            </Label>
            <line
              x1={strip.x}
              x2={strip.x + strip.w}
              y1={y + 12}
              y2={y + 12}
              stroke={GRID}
              strokeWidth={1}
            />
            <polyline
              points={points.join(" ")}
              fill="none"
              stroke={toneColor("on")}
              strokeWidth={1.6}
            />
            {restartsSoFar.map((start) => (
              <Tick
                key={`${start[0]}-${start[1]}`}
                strip={strip}
                at={start[0]}
                y={y + 12}
                tone="block"
                half={5}
              />
            ))}
          </g>
        );
      })}
      <Label x={10} y={92} anchor="start" size={8} mono>
        3
      </Label>
      <Label x={10} y={116} anchor="start" size={8} mono>
        0
      </Label>
      <Cursor
        strip={strip}
        at={at}
        spans={[[24, 34], ...rows.map(({ y }) => [y - 14, y + 14] as const)]}
      />
      <Axis strip={strip} y={204} ticks={[strip.from, 0, 40_000]} />
      <Label x={10} y={220} anchor="start" size={9}>
        {copy.readyPods}
      </Label>
    </g>
  );
}
