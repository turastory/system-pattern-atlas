import { COPY } from "@/entities/pattern/catalog/resource-requests-limits/copy";
import {
  killTimes,
  LIMIT,
  NOLIMIT,
  OOM_LIMIT,
  OOM_NOLIMIT,
  type OomRun,
  PROCS,
  QOS,
  SCENE_TIMING,
  type SceneId,
  SCHEDULE,
  type ThrottleRun,
} from "@/entities/pattern/catalog/resource-requests-limits/simulation";
import {
  FAILED,
  heldMiB,
  HOG,
  latencyY,
  OK,
  REQUEST,
  SLOW,
  timeX,
} from "@/entities/pattern/catalog/resource-requests-limits/stage";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

/** Requests as dots: x the send time, y the latency on a log scale; throttled periods below. */
function LatencyRow({
  y,
  run,
  label,
  copy,
  progress,
}: {
  y: number;
  run: ThrottleRun;
  label: string;
  copy: Copy;
  progress: number;
}) {
  const endMs = 60_000;
  const now = progress * endMs;
  const plotH = 40;
  const base = y + 10 + plotH;
  const tickBase = base + 14;
  const maxThrottled = 10;
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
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
          tone={run.p99 > 100 ? "fail" : "probe"}
        >
          {`${copy.p99(run.p99.toFixed(0))}, ${copy.cpus((run.cpus * 1000).toFixed(0))}`}
        </Label>
      ) : null}
      {[10, 100, 1000].map((ms) => (
        <line
          key={ms}
          x1={X0}
          x2={X1}
          y1={base - latencyY(ms * 1.0001, plotH)}
          y2={base - latencyY(ms * 1.0001, plotH)}
          stroke={WIRE}
          strokeWidth={0.4}
          strokeDasharray={ms === 10 ? undefined : "1 2"}
        />
      ))}
      {run.sent.map((at, i) =>
        at <= now ? (
          <circle
            key={i}
            cx={timeX(endMs, at, X0, X1)}
            cy={base - latencyY(run.latency[i] ?? 0, plotH)}
            r={1.1}
            fill={(run.latency[i] ?? 0) >= 100 ? SLOW : OK}
          />
        ) : null,
      )}
      {run.perSecond.map((s, i) =>
        s.at <= now && s.throttled > 0 ? (
          <rect
            key={`t${i}`}
            x={timeX(endMs, s.at - 1000, X0, X1)}
            y={tickBase - (Math.min(maxThrottled, s.throttled) / maxThrottled) * 8}
            width={Math.max(1, (X1 - X0) / 60 - 0.6)}
            height={(Math.min(maxThrottled, s.throttled) / maxThrottled) * 8}
            fill={FAILED}
          />
        ) : null,
      )}
      <line x1={X0} x2={X1} y1={tickBase} y2={tickBase} stroke={WIRE} strokeWidth={0.6} />
    </g>
  );
}
const LATENCY_ROW = 76;

function ThrottleScene({
  copy,
  progress,
  procs,
}: {
  copy: Copy;
  progress: number;
  procs: boolean;
}) {
  const rows = procs
    ? ([
        [LIMIT, copy.rows.procs2(LIMIT.gomaxprocs)],
        [PROCS, copy.rows.procs2(PROCS.gomaxprocs)],
      ] as const)
    : ([
        [NOLIMIT, copy.rows.nolimit],
        [LIMIT, copy.rows.limit],
      ] as const);
  return (
    <Diagram width={WIDTH} height={44 + rows.length * LATENCY_ROW} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[procs ? "procs" : "throttle"]}
      </Label>
      <Label x={X1} y={24} anchor="end" size={8.5} mono>
        {`${copy.latencyAxis}, ${copy.throttledAxis}`}
      </Label>
      {rows.map(([run, label], i) => (
        <LatencyRow
          key={run.run}
          y={44 + i * LATENCY_ROW}
          run={run}
          label={label}
          copy={copy}
          progress={progress}
        />
      ))}
    </Diagram>
  );
}

function ScheduleScene({ copy, progress }: { copy: Copy; progress: number }) {
  const total = 4000;
  const barY = 52;
  const barH = 22;
  const w = (milli: number) => (milli / total) * (X1 - X0 - 64);
  const segments = [
    { milli: SCHEDULE.requestsBefore, text: copy.schedule.system, color: FAINT },
    ...SCHEDULE.phases
      .toSorted((a, b) => (a === "Pending" ? 1 : 0) - (b === "Pending" ? 1 : 0))
      .map((phase, i) => ({
        milli: 1500,
        text: phase === "Pending" ? copy.schedule.pending : copy.schedule.replica(i + 1),
        color: phase === "Pending" ? FAILED : REQUEST,
        pending: phase === "Pending",
      })),
  ];
  const shown = Math.min(segments.length, Math.floor(progress * (segments.length + 0.5)) + 1);
  let x = X0;
  const end = X0 + w(total);
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.schedule}
      </Label>
      <Label x={X0} y={barY - 8} anchor="start" size={8.5} mono>
        {copy.schedule.axis}
      </Label>
      <rect
        x={X0}
        y={barY}
        width={w(total)}
        height={barH}
        fill="none"
        stroke={WIRE}
        strokeWidth={0.8}
      />
      {segments.slice(0, shown).map((seg, i) => {
        const pending = "pending" in seg && seg.pending;
        const sx = pending ? Math.max(x, end - w(seg.milli) * 0.2) : x;
        const sy = pending ? barY + barH + 18 : barY;
        const node = (
          <g key={i}>
            <rect
              x={pending ? end - w(seg.milli) + 40 : sx}
              y={sy}
              width={w(seg.milli) - 1}
              height={barH}
              fill={pending ? "none" : seg.color}
              stroke={seg.color}
              strokeWidth={pending ? 1 : 0}
              strokeDasharray={pending ? "3 2" : undefined}
              opacity={pending ? 1 : 0.85}
            />
            {i > 0 ? (
              <Label
                x={(pending ? end - w(seg.milli) + 40 : sx) + w(seg.milli) / 2}
                y={sy + barH / 2 + 3}
                size={8.5}
                mono
                tone={pending ? "fail" : "on"}
              >
                {seg.text}
              </Label>
            ) : null}
          </g>
        );
        if (!pending) x += w(seg.milli);
        return node;
      })}
      <Label x={X0} y={barY + barH + 12} anchor="start" size={8} mono>
        {`${copy.schedule.system} ${SCHEDULE.requestsBefore}m`}
      </Label>
      {progress >= 1 ? (
        <Label x={X0} y={138} anchor="start" size={9} mono weight={700} tone="fail">
          {copy.schedule.usage(SCHEDULE.usageCpu)}
        </Label>
      ) : null}
    </Diagram>
  );
}

function OomRow({
  y,
  run,
  label,
  copy,
  progress,
}: {
  y: number;
  run: OomRun;
  label: string;
  copy: Copy;
  progress: number;
}) {
  const endMs = 60_000;
  const now = progress * endMs;
  const plotH = 36;
  const base = y + 10 + plotH;
  const mibY = (mib: number) => base - (mib / HOG.maxMiB) * plotH;
  const starts = run.states.filter((s) => s.state === "running").map((s) => s.at);
  const kills = killTimes(run);
  const path = starts
    .map((start) => {
      const stop = Math.min(now, kills.find((k) => k > start) ?? endMs);
      if (start > now) return "";
      const points: string[] = [];
      for (let t = start; t <= stop; t += HOG.everyMs / 2) {
        const held = Math.min(
          heldMiB(t - start),
          kills.some((k) => k > start) ? HOG.limitMiB : HOG.maxMiB,
        );
        points.push(
          `${points.length === 0 ? "M" : "L"}${timeX(endMs, t, X0, X1).toFixed(1)},${mibY(held).toFixed(1)}`,
        );
      }
      return points.join(" ");
    })
    .join(" ");
  const limited = kills.length > 0;
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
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
          tone={limited ? "fail" : "probe"}
        >
          {limited ? copy.oom.killed(kills.length, run.lastTerminated) : copy.oom.held(HOG.maxMiB)}
        </Label>
      ) : null}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.6} />
      <line
        x1={X0}
        x2={X1 - 30}
        y1={mibY(HOG.limitMiB)}
        y2={mibY(HOG.limitMiB)}
        stroke={limited ? FAILED : WIRE}
        strokeWidth={0.6}
        strokeDasharray="3 2"
      />
      <Label x={X1} y={mibY(HOG.limitMiB) + 3} anchor="end" size={7.5} mono>
        {copy.oom.limit}
      </Label>
      <path d={path} fill="none" stroke={REQUEST} strokeWidth={1} />
      {kills.map((k, i) =>
        k <= now ? (
          <g key={i}>
            <line
              x1={timeX(endMs, k, X0, X1) - 2.5}
              x2={timeX(endMs, k, X0, X1) + 2.5}
              y1={mibY(HOG.limitMiB) - 2.5}
              y2={mibY(HOG.limitMiB) + 2.5}
              stroke={FAILED}
              strokeWidth={1.1}
            />
            <line
              x1={timeX(endMs, k, X0, X1) - 2.5}
              x2={timeX(endMs, k, X0, X1) + 2.5}
              y1={mibY(HOG.limitMiB) + 2.5}
              y2={mibY(HOG.limitMiB) - 2.5}
              stroke={FAILED}
              strokeWidth={1.1}
            />
          </g>
        ) : null,
      )}
    </g>
  );
}

function QosScene({ copy, progress }: { copy: Copy; progress: number }) {
  const mid = (X0 + X1) / 2;
  const half = (X1 - X0) / 2 - 4;
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.qos}
      </Label>
      <Label x={X0} y={28} anchor="start" size={8.5} mono>
        {copy.qos.axis}
      </Label>
      <line x1={mid} x2={mid} y1={36} y2={134} stroke={WIRE} strokeWidth={0.6} />
      <Label x={X0 + 2} y={144} anchor="start" size={7.5} mono>
        -1000
      </Label>
      <Label x={mid} y={144} size={7.5} mono>
        0
      </Label>
      <Label x={X1 - 2} y={144} anchor="end" size={7.5} mono>
        1000
      </Label>
      {QOS.map((pod, i) => {
        const y = 42 + i * 32;
        const v = pod.oomScoreAdj * Math.min(1, progress * 1.4);
        const len = (Math.abs(v) / 1000) * half;
        return (
          <g key={pod.name}>
            <rect
              x={v < 0 ? mid - len : mid}
              y={y + 8}
              width={len}
              height={10}
              fill={pod.qos === "Guaranteed" ? REQUEST : pod.qos === "BestEffort" ? FAILED : SLOW}
            />
            <Label
              x={pod.oomScoreAdj < 0 ? mid + 4 : mid - 4}
              y={y + 16}
              anchor={pod.oomScoreAdj < 0 ? "start" : "end"}
              size={9}
              mono
              tone="on"
            >
              {`${pod.qos} ${pod.oomScoreAdj}`}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ResourceRequestsLimitsScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "schedule") return <ScheduleScene copy={copy} progress={progress} />;
  if (scene === "throttle" || scene === "procs")
    return <ThrottleScene copy={copy} progress={progress} procs={scene === "procs"} />;
  if (scene === "qos") return <QosScene copy={copy} progress={progress} />;
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.oom}
      </Label>
      <OomRow y={36} run={OOM_LIMIT} label={copy.rows.oomLimit} copy={copy} progress={progress} />
      <OomRow
        y={94}
        run={OOM_NOLIMIT}
        label={copy.rows.oomNolimit}
        copy={copy}
        progress={progress}
      />
    </Diagram>
  );
}
