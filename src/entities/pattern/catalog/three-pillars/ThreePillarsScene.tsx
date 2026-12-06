import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/three-pillars/copy";
import {
  EXEMPLAR,
  LINK,
  LOGS,
  METRICS,
  SCENE_TIMING,
  type SceneId,
  TRACE,
  VOLUME,
} from "@/entities/pattern/catalog/three-pillars/simulation";
import {
  ERROR,
  humanBytes,
  IDLE,
  INCIDENT,
  linePoints,
  LINKED,
  scaleX,
} from "@/entities/pattern/catalog/three-pillars/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;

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

const fit = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

/** Chapter 1: the shop's p99 and 5xx ratio over the run, the incident band behind them. */
function MetricsScene({ copy, progress }: { copy: Copy; progress: number }) {
  const t0 = 0;
  const t1 = 100;
  const cx0 = 56;
  const cx1 = 300;
  const until = progress * t1;
  const bandX0 = scaleX(30, t0, t1, cx0, cx1);
  const bandX1 = scaleX(60, t0, t1, cx0, cx1);
  const p99Box = { x0: cx0, x1: cx1, y0: 24, y1: 64, t0, t1, vMax: 0.5 };
  const errBox = { x0: cx0, x1: cx1, y0: 78, y1: 108, t0, t1, vMax: 0.15 };
  const [p99Before, p99During] = METRICS.shopP99At;
  const [, errDuring] = METRICS.errorRatioAt;
  const routeCode = [...new Set(METRICS.labelSets.map((s) => s.split(" ").slice(1).join(" ")))];
  return (
    <Frame copy={copy} scene="metrics" height={154}>
      <rect x={bandX0} y={20} width={bandX1 - bandX0} height={90} fill={INCIDENT} />
      <Label x={X0} y={30} anchor="start" size={8.5} mono tone="on">
        {copy.p99}
      </Label>
      <Label x={X0} y={84} anchor="start" size={8} mono tone="fail">
        {copy.errors}
      </Label>
      <line x1={cx0} x2={cx1} y1={64} y2={64} stroke={WIRE} strokeWidth={0.8} />
      <line x1={cx0} x2={cx1} y1={108} y2={108} stroke={WIRE} strokeWidth={0.8} />
      <polyline
        points={linePoints(METRICS.shopP99, until, p99Box)}
        fill="none"
        stroke={INK}
        strokeWidth={1.4}
      />
      <polyline
        points={linePoints(METRICS.errorRatio, until, errBox)}
        fill="none"
        stroke={ERROR}
        strokeWidth={1.4}
      />
      {[0, 30, 60, 90].map((s) => (
        <Label key={s} x={scaleX(s, t0, t1, cx0, cx1)} y={118} size={8} mono>
          {copy.seconds(s)}
        </Label>
      ))}
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={134} anchor="start" size={8.5} mono weight={700} tone="block">
            {`${copy.p99} ${copy.p99Value(p99Before)} / ${copy.p99Value(p99During)}, ${copy.errors} ${copy.ratio(errDuring)}`}
          </Label>
          <Label x={X0} y={148} anchor="start" size={8.5} mono>
            {copy.labels(routeCode.join(", "))}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

/** Chapter 2: the incident's shop lines by warehouse, requests in grey and 5xx in red. */
function LogsScene({ copy, progress }: { copy: Copy; progress: number }) {
  const max = Math.max(...LOGS.incident.map((w) => w.requests));
  const grow = Math.min(1, progress / 0.7);
  const error = String(LOGS.example.error);
  return (
    <Frame copy={copy} scene="logs" height={124}>
      <Label x={X0} y={26} anchor="start" size={7.5} mono tone="fail">
        {fit(`${String(LOGS.example.status)} ${error}`, 70)}
      </Label>
      {LOGS.incident.map((w, i) => {
        const y = 46 + i * 18;
        const wReq = (w.requests / max) * 150 * grow;
        const wErr = (w.errors / max) * 150 * grow;
        return (
          <g key={w.warehouse}>
            <Label x={X0} y={y} anchor="start" size={8.5} mono tone={w.errors ? "fail" : "on"}>
              {w.warehouse}
            </Label>
            <rect x={36} y={y - 5} width={wReq} height={10} fill={IDLE} />
            <rect x={36} y={y - 5} width={wErr} height={10} fill={ERROR} />
            {progress >= 1 ? (
              <Label x={196} y={y} anchor="start" size={8} mono tone={w.errors ? "fail" : "on"}>
                {`${copy.warehouse.requests} ${w.requests}, ${copy.warehouse.errors} ${w.errors}`}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Frame>
  );
}

/** Chapter 3: the exemplar's spans, each bar its duration and the dark part its own time. */
function TracesScene({ copy, progress }: { copy: Copy; progress: number }) {
  const max = Math.max(...TRACE.exemplar.map((s) => s.durationMs));
  const bx0 = 150;
  const bw = 140;
  const grow = Math.min(1, progress / 0.7);
  const db = TRACE.exemplar.at(-1)!;
  return (
    <Frame copy={copy} scene="traces" height={116}>
      {TRACE.exemplar.map((s, i) => {
        const y = 28 + i * 16;
        const x = bx0 + i * 2;
        const w = (s.durationMs / max) * (bw - i * 2) * grow;
        const self = (s.selfMs / max) * (bw - i * 2) * grow;
        return (
          <g key={i}>
            <Label x={X0 + i * 6} y={y} anchor="start" size={8} mono tone="on">
              {`${s.service} ${s.name}`}
            </Label>
            <rect x={x} y={y - 5} width={w} height={10} fill={IDLE} />
            <rect
              x={x + w - self}
              y={y - 5}
              width={Math.max(self, 0.8)}
              height={10}
              fill={s.isError && s.selfMs > 1 ? ERROR : INK}
            />
            {progress >= 1 ? (
              <Label x={bx0 + bw + 6} y={y} anchor="start" size={8} mono>
                {copy.ms(Number(s.durationMs.toFixed(1)))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {progress >= 1 ? (
        <Label x={X0} y={104} anchor="start" size={8.5} mono weight={700} tone="fail">
          {`${db.name} ${copy.span.self} ${copy.ms(Number(db.selfMs.toFixed(1)))} / ${copy.ms(Number(max.toFixed(1)))}`}
        </Label>
      ) : null}
    </Frame>
  );
}

/** A line with every occurrence of `id` drawn in the link colour once `shown`. */
function IdLine({ y, text, id, shown }: { y: number; text: string; id: string; shown: boolean }) {
  const parts = text.split(id);
  return (
    <Label x={24} y={y} anchor="start" size={7.3} mono tone={shown ? "on" : "idle"}>
      {parts.map((part, i) => (
        <tspan key={i}>
          {part}
          {i < parts.length - 1 ? (
            <tspan fill={shown ? LINKED : undefined} fontWeight={700}>
              {id}
            </tspan>
          ) : null}
        </tspan>
      ))}
    </Label>
  );
}

/** Chapter 4: the exemplar's trace_id found in the trace and in both services' log lines. */
function LinkScene({ copy, progress }: { copy: Copy; progress: number }) {
  const id = LINK.traceId;
  const short = `${id.slice(0, 12)}…`;
  const ex = `le="${EXEMPLAR.le}" code="${EXEMPLAR.code}" # {trace_id="${short}"} ${EXEMPLAR.seconds}`;
  const db = TRACE.exemplar.at(-1)!;
  const trace = `${short} ${copy.spansCount(LINK.spans)}, ${db.name} ${copy.ms(Number(db.selfMs.toFixed(1)))}`;
  const shop = `shop ${String(LINK.shopLog.status)} ${String(LINK.shopLog.error)}`;
  const inv = `inventory ${String(LINK.inventoryLog.status)} ${String(LINK.inventoryLog.error)}`;
  const steps = [0.15, 0.4, 0.65, 0.75];
  const dots = [40, 70, 100, 112];
  const reached = steps.filter((s) => progress >= s).length;
  return (
    <Frame copy={copy} scene="link" height={124}>
      {reached > 1 ? (
        <line x1={14} x2={14} y1={40} y2={dots[reached - 1]} stroke={LINKED} strokeWidth={1.4} />
      ) : null}
      {dots.map((y, i) => (
        <circle key={y} cx={14} cy={y} r={2.5} fill={i < reached ? LINKED : IDLE} />
      ))}
      <Label x={24} y={28} anchor="start" size={8.5} mono weight={700} tone="on">
        {copy.lane.metric}
      </Label>
      <IdLine y={40} text={fit(ex, 66)} id={short} shown={reached >= 1} />
      <Label x={24} y={58} anchor="start" size={8.5} mono weight={700} tone="on">
        {copy.lane.trace}
      </Label>
      <IdLine y={70} text={trace} id={short} shown={reached >= 2} />
      <Label x={24} y={88} anchor="start" size={8.5} mono weight={700} tone="on">
        {copy.lane.log}
      </Label>
      <IdLine y={100} text={fit(shop, 66)} id={short} shown={reached >= 3} />
      <IdLine y={112} text={fit(inv, 66)} id={short} shown={reached >= 4} />
    </Frame>
  );
}

/** Chapter 5: bytes per signal for the same requests, then p99 by warehouse from wide lines. */
function WideScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    [copy.volume.metrics, VOLUME.metrics.bytes, copy.volume.metricsUnit(VOLUME.metrics.samples)],
    [copy.volume.logs, VOLUME.logs.bytes, copy.volume.logsUnit(VOLUME.logs.lines)],
    [copy.volume.traces, VOLUME.traces.bytes, copy.volume.tracesUnit(VOLUME.traces.spans)],
  ] as const;
  const max = Math.max(...rows.map((r) => r[1]));
  const grow = Math.min(1, progress / 0.5);
  const p99Max = Math.max(...LOGS.incident.map((w) => w.p99Ms));
  const groups = Math.max(0, (progress - 0.5) / 0.5);
  return (
    <Frame copy={copy} scene="wide" height={132}>
      {rows.map(([label, bytes, unit], i) => {
        const y = 28 + i * 16;
        const w = Math.max(1, (bytes / max) * 150 * grow);
        return (
          <g key={label}>
            <Label x={X0} y={y} anchor="start" size={8.5} mono tone="on">
              {label}
            </Label>
            <rect x={70} y={y - 5} width={w} height={10} fill={i === 2 ? LINKED : IDLE} />
            {grow >= 1 ? (
              <Label x={70 + w + 6} y={y} anchor="start" size={8} mono>
                {`${humanBytes(bytes)}, ${unit}`}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={X0} y={84} anchor="start" size={8.5} mono tone="on">
        {copy.byWarehouse}
      </Label>
      {LOGS.incident.map((w, i) => {
        const x = X0 + i * 84;
        const isSlow = w.errors > 0;
        return (
          <g key={w.warehouse}>
            <Label x={x} y={100} anchor="start" size={8} mono tone={isSlow ? "fail" : "on"}>
              {`${w.warehouse} ${copy.ms(Number(w.p99Ms.toFixed(1)))}`}
            </Label>
            <rect
              x={x}
              y={108}
              width={Math.max(1, (w.p99Ms / p99Max) * 72 * groups)}
              height={8}
              fill={isSlow ? ERROR : IDLE}
            />
          </g>
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ThreePillarsScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "metrics") return <MetricsScene copy={copy} progress={progress} />;
  if (scene === "logs") return <LogsScene copy={copy} progress={progress} />;
  if (scene === "traces") return <TracesScene copy={copy} progress={progress} />;
  if (scene === "link") return <LinkScene copy={copy} progress={progress} />;
  return <WideScene copy={copy} progress={progress} />;
}
