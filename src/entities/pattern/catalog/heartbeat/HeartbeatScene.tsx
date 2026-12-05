import { COPY } from "@/entities/pattern/catalog/heartbeat/copy";
import { RECORDED } from "@/entities/pattern/catalog/heartbeat/recordedRuns";
import {
  caseOf,
  FIXED_TIMEOUT_MS,
  MULTIPLIERS,
  outcomeOf,
  PHI,
  pauseRun,
  phiCurve,
  phiRun,
  timeoutRun,
  tradeoffGrid,
  type SceneId,
} from "@/entities/pattern/catalog/heartbeat/simulation";
import {
  seconds,
  shownArrivals,
  silenceAt,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/heartbeat/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { pathD, type Point } from "@/shared/sim/geometry";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

const QUIET = caseOf(RECORDED, "quiet-kill");
const STOP = caseOf(RECORDED, "quiet-stop");
const NOISY = caseOf(RECORDED, "noisy-100");
const CRASH = timeoutRun(QUIET, FIXED_TIMEOUT_MS);
const PAUSE = pauseRun(STOP);
const GRID_CELLS = tradeoffGrid(RECORDED);
const PHI_QUIET = phiRun(QUIET);
const PHI_NOISY = phiRun(NOISY);

/** Recorded windows (ms) and how many times slower each timeline scene plays them. */
const CRASH_WINDOW = { from: -800, to: 500, slow: 4 } as const;
const PAUSE_WINDOW = { from: -600, to: 2_700, slow: 2 } as const;
const PHI_WINDOW = { from: 0, to: 500, slow: 8 } as const;
const GRID_MS = 4_800;

type Copy = (typeof COPY)[keyof typeof COPY];

const sceneLength = (scene: SceneId): number => {
  if (scene === "tradeoff") return GRID_MS;
  const window = scene === "crash" ? CRASH_WINDOW : scene === "pause" ? PAUSE_WINDOW : PHI_WINDOW;
  return (window.to - window.from) * window.slow;
};

/** One chapter's scene: a recorded heartbeat trace replayed through a detector. */
export function HeartbeatScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = sceneLength(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const ms = Math.min(time, length);
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "crash" ? (
        <CrashView at={CRASH_WINDOW.from + ms / CRASH_WINDOW.slow} copy={copy} />
      ) : scene === "tradeoff" ? (
        <GridView shown={ms / GRID_MS} copy={copy} />
      ) : scene === "pause" ? (
        <PauseView at={PAUSE_WINDOW.from + ms / PAUSE_WINDOW.slow} copy={copy} />
      ) : (
        <PhiView at={PHI_WINDOW.from + ms / PHI_WINDOW.slow} copy={copy} />
      )}
      {ended ? (
        <Label
          x={342}
          y={232}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "adapted" ? "on" : outcome === "marked-dead" ? "block" : "fail"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Heartbeats on a strip ---------- */

function Beats({
  arrivals,
  strip,
  y,
  now,
}: {
  readonly arrivals: readonly number[];
  readonly strip: Strip;
  readonly y: number;
  readonly now: number;
}) {
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
      {shownArrivals(arrivals, strip, now).map((at) => (
        <circle key={at} cx={stripX(strip, at)} cy={y} r={3} fill={toneColor("on")} />
      ))}
    </g>
  );
}

function Tick({
  strip,
  at,
  y,
  tone,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
  readonly tone: "fail" | "block" | "on";
}) {
  const x = stripX(strip, at);
  return <line x1={x} x2={x} y1={y - 8} y2={y + 8} stroke={toneColor(tone)} strokeWidth={1.6} />;
}

/* ---------- Crash: a fixed timeout ---------- */

const SENDER: Point = [70, 76];
const MONITOR: Point = [282, 76];

function CrashView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, from: CRASH_WINDOW.from, to: CRASH_WINDOW.to };
  const killed = at >= 0;
  const dead = at >= CRASH.suspectedAt;
  const silence = silenceAt(QUIET.arrivals, at);
  const caption = dead
    ? copy.crashSteps.dead
    : killed
      ? copy.crashSteps.killed
      : copy.crashSteps.steady;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup(QUIET.intervalMs, FIXED_TIMEOUT_MS)}
      </Label>
      {dead ? (
        <Label x={342} y={16} anchor="end" size={10} mono tone="on">
          {copy.detected(seconds(CRASH.suspectedAt))}
        </Label>
      ) : null}
      <Lane
        points={[
          [SENDER[0] + 46, SENDER[1]],
          [MONITOR[0] - 46, MONITOR[1]],
        ]}
        tone={killed ? "idle" : "on"}
        weight={1.4}
        dashed={killed}
      />
      <Node
        x={SENDER[0]}
        y={SENDER[1]}
        w={92}
        h={34}
        radius={6}
        role="service"
        label={copy.sender}
        fontSize={11}
        {...(killed ? { tone: "fail" as const } : {})}
      />
      <Node
        x={MONITOR[0]}
        y={MONITOR[1]}
        w={92}
        h={34}
        radius={6}
        role="worker"
        label={copy.monitor}
        fontSize={11}
        countdown={dead ? 0 : Math.max(0, 1 - silence / FIXED_TIMEOUT_MS)}
        {...(dead ? { tone: "block" as const } : {})}
      />
      <Label x={MONITOR[0]} y={MONITOR[1] + 36} size={10} mono tone={dead ? "block" : "idle"}>
        {`${Math.round(Math.min(silence, FIXED_TIMEOUT_MS))}ms`}
      </Label>
      <Beats arrivals={QUIET.arrivals} strip={strip} y={168} now={at} />
      {killed ? <Tick strip={strip} at={0} y={168} tone="fail" /> : null}
      {dead ? <Tick strip={strip} at={CRASH.suspectedAt} y={168} tone="block" /> : null}
      <line
        x1={stripX(strip, at)}
        x2={stripX(strip, at)}
        y1={160}
        y2={176}
        stroke={FAINT}
        strokeWidth={0.8}
      />
      {[strip.from, 0, strip.to].map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={186}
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

/* ---------- Trade-off grid ---------- */

const COLUMN_X = [124, 180, 236, 292] as const;

function GridView({ shown, copy }: { readonly shown: number; readonly copy: Copy }) {
  const rows = [...new Set(GRID_CELLS.map((cell) => cell.intervalMs))];
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.gridHeader}
      </Label>
      <Label x={(COLUMN_X[0] + COLUMN_X[3]) / 2} y={28} size={9}>
        {copy.gridColumnsLabel}
      </Label>
      {MULTIPLIERS.map((multiplier, index) => (
        <Label
          key={multiplier}
          x={COLUMN_X[index] ?? 0}
          y={46}
          size={10}
          weight={600}
          tone="on"
          mono
        >
          {copy.gridColumn(multiplier)}
        </Label>
      ))}
      <Label x={10} y={46} anchor="start" size={9}>
        {copy.gridCorner}
      </Label>
      {rows.map((interval, row) => {
        const y = 76 + row * 50;
        return (
          <g key={interval}>
            <Label x={10} y={y} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.gridRow(interval)}
            </Label>
            {MULTIPLIERS.map((multiplier, column) => {
              const cell = GRID_CELLS.find(
                (item) => item.intervalMs === interval && item.multiplier === multiplier,
              );
              const visible = shown >= (column + 0.5) / MULTIPLIERS.length;
              if (!cell || !visible) return null;
              const x = COLUMN_X[column] ?? 0;
              return (
                <g key={multiplier}>
                  <rect
                    x={x - 26}
                    y={y - 18}
                    width={52}
                    height={36}
                    rx={4}
                    fill="none"
                    stroke={GRID}
                  />
                  <Label x={x} y={y - 7} size={10} mono tone="on">
                    {seconds(cell.suspectedAt)}
                  </Label>
                  <Label x={x} y={y + 8} size={9} mono tone={cell.suspicions > 0 ? "fail" : "idle"}>
                    {copy.gridMistakes(cell.suspicions)}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

/* ---------- Crash and pause look the same ---------- */

function PauseView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, from: PAUSE_WINDOW.from, to: PAUSE_WINDOW.to };
  const crashSuspected = timeoutRun(QUIET, FIXED_TIMEOUT_MS).suspectedAt;
  const rows = [
    {
      y: 84,
      label: copy.killRow,
      arrivals: QUIET.arrivals,
      suspectedAt: crashSuspected,
      back: null,
    },
    {
      y: 164,
      label: copy.stopRow(Math.round(PAUSE.continuedAt / 1000) * 1000),
      arrivals: STOP.arrivals,
      suspectedAt: PAUSE.suspectedAt,
      back: PAUSE.resumedAt,
    },
  ];
  const caption =
    at >= PAUSE.resumedAt
      ? copy.pauseSteps.back
      : at >= 0
        ? copy.pauseSteps.silent
        : copy.pauseSteps.before;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup(QUIET.intervalMs, FIXED_TIMEOUT_MS)}
      </Label>
      {rows.map((row) => (
        <g key={row.y}>
          <Label x={30} y={row.y - 26} anchor="start" size={10} weight={600} tone="on" mono>
            {row.label}
          </Label>
          <Beats arrivals={row.arrivals} strip={strip} y={row.y} now={at} />
          {at >= 0 ? <Tick strip={strip} at={0} y={row.y} tone="fail" /> : null}
          {at >= row.suspectedAt ? (
            <>
              <Tick strip={strip} at={row.suspectedAt} y={row.y} tone="block" />
              <Label
                x={stripX(strip, row.suspectedAt) + 4}
                y={row.y + 18}
                anchor="start"
                size={9}
                mono
                tone="block"
              >
                {copy.suspected(seconds(row.suspectedAt))}
              </Label>
            </>
          ) : null}
          {row.back !== null && at >= row.back ? (
            <Label x={326} y={row.y + 18} anchor="end" size={9} mono tone="on">
              {copy.resumed(seconds(row.back))}
            </Label>
          ) : null}
        </g>
      ))}
      {rows.map((row) => (
        <line
          key={row.y}
          x1={stripX(strip, at)}
          x2={stripX(strip, at)}
          y1={row.y - 8}
          y2={row.y + 8}
          stroke={FAINT}
          strokeWidth={0.8}
        />
      ))}
      {[strip.from, 0, 2_000].map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={200}
          anchor={index === 0 ? "start" : "middle"}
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

/* ---------- φ after the crash ---------- */

const PLOT = { x: 40, y: 56, w: 286, h: 130 } as const;
const PHI_MAX = 12;
const plotX = (ms: number) =>
  PLOT.x + ((ms - PHI_WINDOW.from) / (PHI_WINDOW.to - PHI_WINDOW.from)) * PLOT.w;
const plotY = (phi: number) => PLOT.y + PLOT.h - (Math.min(phi, PHI_MAX) / PHI_MAX) * PLOT.h;
const SAMPLES = Array.from({ length: 101 }, (_, index) => (index / 100) * PHI_WINDOW.to);

function curvePoints(rc: typeof QUIET, lastArrival: number, upTo: number): Point[] {
  const times = SAMPLES.filter((t) => t >= lastArrival && t <= upTo);
  const values = phiCurve(
    rc,
    times.map((t) => t - lastArrival),
  );
  return times.map((t, index) => [plotX(t), plotY(values[index] ?? 0)] as const);
}

function PhiView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const lines = [
    { run: PHI_QUIET, rc: QUIET, label: copy.quiet, dashed: false, legendY: 12 },
    { run: PHI_NOISY, rc: NOISY, label: copy.noisy, dashed: true, legendY: 26 },
  ];
  return (
    <g>
      {lines.map((line) => (
        <g key={line.label}>
          <line
            x1={196}
            x2={216}
            y1={line.legendY}
            y2={line.legendY}
            stroke={toneColor("on")}
            strokeWidth={1.6}
            strokeDasharray={line.dashed ? "4 3" : undefined}
          />
          <Label x={222} y={line.legendY} anchor="start" size={9}>
            {line.label}
          </Label>
        </g>
      ))}
      <line
        x1={PLOT.x}
        x2={PLOT.x + PLOT.w}
        y1={PLOT.y + PLOT.h}
        y2={PLOT.y + PLOT.h}
        stroke={GRID}
      />
      <line x1={PLOT.x} x2={PLOT.x} y1={PLOT.y} y2={PLOT.y + PLOT.h} stroke={GRID} />
      <line
        x1={PLOT.x}
        x2={PLOT.x + PLOT.w}
        y1={plotY(PHI.threshold)}
        y2={plotY(PHI.threshold)}
        stroke={toneColor("block")}
        strokeDasharray="5 4"
        strokeWidth={1}
      />
      <Label x={PLOT.x - 4} y={plotY(PHI.threshold)} anchor="end" size={9} mono tone="block">
        {String(PHI.threshold)}
      </Label>
      <Label x={PLOT.x - 4} y={PLOT.y} anchor="end" size={10} weight={600} tone="on">
        φ
      </Label>
      {lines.map((line) => {
        const points = curvePoints(line.rc, line.run.lastArrival, at);
        return points.length > 1 ? (
          <path
            key={line.label}
            d={pathD(points)}
            fill="none"
            stroke={toneColor("on")}
            strokeWidth={1.6}
            strokeDasharray={line.dashed ? "4 3" : undefined}
          />
        ) : null;
      })}
      {lines.map((line) =>
        at >= line.run.suspectedAt ? (
          <g key={line.label}>
            <circle
              cx={plotX(line.run.suspectedAt)}
              cy={plotY(PHI.threshold)}
              r={3.5}
              fill={toneColor("block")}
            />
            <Label x={plotX(line.run.suspectedAt)} y={PLOT.y - 10} size={9} mono tone="block">
              {seconds(line.run.suspectedAt)}
            </Label>
          </g>
        ) : null,
      )}
      {[0, 250, 500].map((tick, index) => (
        <Label
          key={tick}
          x={plotX(tick)}
          y={PLOT.y + PLOT.h + 10}
          anchor={index === 0 ? "start" : index === 2 ? "end" : "middle"}
          size={8}
          mono
        >
          {`${tick}`}
        </Label>
      ))}
      <Label x={PLOT.x + PLOT.w} y={PLOT.y + PLOT.h + 22} anchor="end" size={8}>
        {copy.axis}
      </Label>
    </g>
  );
}
