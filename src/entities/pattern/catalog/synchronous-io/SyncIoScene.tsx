import { COPY } from "@/entities/pattern/catalog/synchronous-io/copy";
import {
  RECORDED,
  type ModelRunName,
} from "@/entities/pattern/catalog/synchronous-io/recordedRuns";
import {
  SCENE_TIMING,
  storyRun,
  type SceneId,
} from "@/entities/pattern/catalog/synchronous-io/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BLOCK = STATE.block.strong;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const grouped = (value: number) => value.toLocaleString("en-US");

/** Chapter 1: one request on a thread, blocking for the whole I/O or giving the thread back. */
function HoldScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { cpuMs, ioMs } = RECORDED.config;
  const total = cpuMs + ioMs;
  const left = X0;
  const width = X1 - X0;
  const now = progress * total;
  // CPU halves are drawn at least 3 units wide so they stay visible next to 2,000 ms.
  const cpuW = 3;
  const x = (ms: number) => left + (ms / total) * width;
  const rows = [
    { y: 40, label: copy.blocking, held: total, isBlocking: true },
    { y: 96, label: copy.async, held: cpuMs, isBlocking: false },
  ];
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.hold}
      </Label>
      {rows.map((row) => {
        const ioEnd = Math.min(now, cpuMs / 2 + ioMs);
        const ioW = Math.max(0, x(ioEnd) - x(cpuMs / 2));
        return (
          <g key={row.label}>
            <Label x={X0} y={row.y} anchor="start" size={9.5} mono weight={700} tone="on">
              {row.label}
            </Label>
            <rect
              x={left}
              y={row.y + 9}
              width={width}
              height={12}
              fill="none"
              stroke={WIRE}
              strokeWidth={0.6}
            />
            <rect x={left} y={row.y + 9} width={cpuW} height={12} fill={INK} />
            {row.isBlocking ? (
              <rect x={left + cpuW} y={row.y + 9} width={ioW} height={12} fill={BLOCK} />
            ) : (
              <line
                x1={left + cpuW}
                y1={row.y + 15}
                x2={left + cpuW + ioW}
                y2={row.y + 15}
                stroke={INK}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}
            {now >= total ? (
              <rect x={X1 - cpuW} y={row.y + 9} width={cpuW} height={12} fill={INK} />
            ) : null}
            {now >= total ? (
              <Label
                x={X1}
                y={row.y}
                anchor="end"
                size={9.5}
                mono
                weight={700}
                tone={row.isBlocking ? "block" : "on"}
              >
                {copy.held(grouped(row.held))}
              </Label>
            ) : null}
            <Label x={X0} y={row.y + 31} anchor="start" size={8.5} mono>
              {row.isBlocking ? `${copy.cpu} + ${copy.wait}` : copy.cpu}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/** A small time chart: one or more series over the minute of arrivals, with a cap line. */
function SeriesChart({
  y,
  height,
  max,
  label,
  series,
  share,
  cap,
}: {
  y: number;
  height: number;
  max: number;
  label: string;
  series: readonly {
    readonly values: readonly number[];
    readonly color: string;
    readonly end: string;
    readonly tone: "on" | "block";
    /** Where the end label sits; next to the line's end by default. */
    readonly labelY?: number;
  }[];
  share: number;
  cap?: number;
}) {
  const left = X0;
  const right = 196;
  const px = (i: number, n: number) => left + (i / (n - 1)) * (right - left);
  const py = (v: number) => y + height - (Math.min(v, max) / max) * height;
  return (
    <g>
      <Label x={X0} y={y - 9} anchor="start" size={9} mono>
        {label}
      </Label>
      <line x1={left} y1={y + height} x2={right} y2={y + height} stroke={INK} strokeWidth={0.6} />
      {cap !== undefined ? (
        <line
          x1={left}
          y1={py(cap)}
          x2={right}
          y2={py(cap)}
          stroke={GRID}
          strokeWidth={1}
          strokeDasharray="4 3"
        />
      ) : null}
      {series.map((line, index) => {
        const n = line.values.length;
        const shown = Math.max(1, Math.round(share * n));
        const points = line.values
          .slice(0, shown)
          .map((v, i) => `${px(i, n).toFixed(1)},${py(v).toFixed(1)}`)
          .join(" ");
        const last = line.values[shown - 1]!;
        return (
          <g key={index}>
            <polyline points={points} fill="none" stroke={line.color} strokeWidth={1.6} />
            {share >= 1 ? (
              <Label
                x={X1}
                y={line.labelY ?? Math.max(y + 2, Math.min(y + height - 2, py(last)))}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={line.tone}
              >
                {line.end}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

const busyOf = (name: ModelRunName) => storyRun(name).timeline.map((sample) => sample.busy);
const queuedOf = (name: ModelRunName) => storyRun(name).timeline.map((sample) => sample.queued);

/** Chapter 2: blocking pool at 80 and 150 arrivals per second; threads held and the queue. */
function ExhaustScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { threadsMax } = RECORDED.config;
  const slow = RECORDED.model.blocking80;
  const fast = RECORDED.model.blocking150;
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.exhaust}
      </Label>
      <SeriesChart
        y={40}
        height={46}
        max={threadsMax}
        cap={threadsMax}
        label={copy.busyAxis}
        share={progress}
        series={[
          {
            values: busyOf("blocking150"),
            color: BLOCK,
            end: `${copy.perSec(150)}: ${copy.meanBusy(String(fast.meanBusy))}`,
            tone: "block",
          },
          {
            values: busyOf("blocking80"),
            color: INK,
            end: `${copy.perSec(80)}: ${copy.meanBusy(String(slow.meanBusy))}`,
            tone: "on",
            labelY: 58,
          },
        ]}
      />
      <SeriesChart
        y={116}
        height={34}
        max={fast.maxQueued}
        label={copy.queueAxis}
        share={progress}
        series={[
          {
            values: queuedOf("blocking150"),
            color: BLOCK,
            end: copy.queued(grouped(fast.maxQueued)),
            tone: "block",
          },
        ]}
      />
      {progress >= 1 ? (
        <Label x={X1} y={166} anchor="end" size={9} mono weight={700} tone="block">
          {copy.timedOut(grouped(fast.timedOut), grouped(fast.arrived))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 3: the same 150 arrivals per second, blocking against async threads. */
function AsyncScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { threadsMax } = RECORDED.config;
  const blocking = RECORDED.model.blocking150;
  const async = RECORDED.model.async150;
  return (
    <Diagram width={WIDTH} height={120} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.async}
      </Label>
      <SeriesChart
        y={40}
        height={56}
        max={threadsMax}
        cap={threadsMax}
        label={copy.busyAxis}
        share={progress}
        series={[
          {
            values: busyOf("blocking150"),
            color: BLOCK,
            end: `${copy.thumb.blocking}: ${copy.meanBusy(String(blocking.meanBusy))}`,
            tone: "block",
          },
          {
            values: busyOf("async150"),
            color: INK,
            end: `${copy.thumb.async}: ${copy.meanBusy(String(async.meanBusy))}`,
            tone: "on",
          },
        ]}
      />
    </Diagram>
  );
}

/** Chapter 4: OS threads before and while goroutines wait on the network or in read(2). */
function GoScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { network, syscall } = RECORDED.go;
  const max = syscall.threadsDuring;
  const rows = [
    {
      label: copy.network(network.calls),
      before: network.threadsBefore,
      during: network.threadsDuring,
      tone: "on" as const,
    },
    {
      label: copy.syscall(syscall.readers),
      before: syscall.threadsBefore,
      during: syscall.threadsDuring,
      tone: "block" as const,
    },
  ];
  const barW = X1 - X0;
  return (
    <Diagram width={WIDTH} height={130} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.go}
      </Label>
      {rows.map((row, index) => {
        const y = 38 + index * 46;
        const t = clamp((progress * 1.25 - index * 0.5) * 2);
        const shown = row.before + (row.during - row.before) * t;
        return (
          <g key={row.label}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
              {row.label}
            </Label>
            <rect
              x={X0}
              y={y + 8}
              width={barW}
              height={10}
              fill="none"
              stroke={WIRE}
              strokeWidth={0.6}
            />
            <rect
              x={X0}
              y={y + 8}
              width={(shown / max) * barW}
              height={10}
              fill={row.tone === "block" ? BLOCK : INK}
            />
            {t >= 1 ? (
              <Label x={X0} y={y + 28} anchor="start" size={9} mono weight={700} tone={row.tone}>
                {copy.threads(row.before, row.during)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 5: answered requests per second in the four model runs. */
function LimitsScene({ copy, progress }: { copy: Copy; progress: number }) {
  const runs: { name: ModelRunName; mode: string; rate: number; isBad: boolean }[] = [
    { name: "blocking80", mode: copy.blocking, rate: 80, isBad: false },
    { name: "async80", mode: copy.async, rate: 80, isBad: false },
    { name: "blocking150", mode: copy.blocking, rate: 150, isBad: true },
    { name: "async150", mode: copy.async, rate: 150, isBad: false },
  ];
  const max = 150;
  const barW = X1 - X0;
  return (
    <Diagram width={WIDTH} height={30 + runs.length * 32} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.limits}
      </Label>
      {runs.map((run, index) => {
        const y = 34 + index * 32;
        const t = clamp((progress * 1.25 - index / runs.length) * runs.length);
        const value = RECORDED.model[run.name].answeredPerSec;
        return (
          <g key={run.name}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
              {copy.runLabel(run.mode, run.rate)}
            </Label>
            <rect
              x={X0}
              y={y + 8}
              width={barW}
              height={9}
              fill="none"
              stroke={WIRE}
              strokeWidth={0.6}
            />
            <rect
              x={X0}
              y={y + 8}
              width={(value / max) * barW * t}
              height={9}
              fill={run.isBad ? BLOCK : INK}
            />
            {t >= 1 ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={run.isBad ? "block" : "on"}
              >
                {String(value)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function SyncIoScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  switch (scene) {
    case "hold":
      return <HoldScene copy={copy} progress={progress} />;
    case "exhaust":
      return <ExhaustScene copy={copy} progress={progress} />;
    case "async":
      return <AsyncScene copy={copy} progress={progress} />;
    case "go":
      return <GoScene copy={copy} progress={progress} />;
    case "limits":
      return <LimitsScene copy={copy} progress={progress} />;
  }
}
