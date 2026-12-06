import { COPY } from "@/entities/pattern/catalog/connection-pooling/copy";
import {
  BOUNCER,
  INSTANCES,
  LITTLE,
  LITTLE_END_MS,
  LITTLE_MAX,
  num,
  POOL_MAX,
  RUN,
  SCENE_TIMING,
  SEQUENTIAL,
  type Request,
  type SceneId,
} from "@/entities/pattern/catalog/connection-pooling/simulation";
import {
  COLOR,
  durationLabel,
  requestParts,
  timeX,
} from "@/entities/pattern/catalog/connection-pooling/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, INK, MUTED, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

function duration(ms: number, copy: Copy): string {
  const label = durationLabel(ms);
  return `${label.value}${copy.unit[label.unit]}`;
}

/** One lane of request bars: amber while opening a connection, grey for the query. */
function RequestLane({
  y,
  items,
  endMs,
  now,
}: {
  y: number;
  items: readonly Request[];
  endMs: number;
  now: number;
}) {
  const x = (at: number) => timeX(endMs, at, X0, X1);
  return (
    <g>
      <line x1={X0} x2={X1} y1={y + 6} y2={y + 6} stroke={WIRE} />
      {items.map((request, index) => {
        if (request.start >= endMs || request.start > now) return null;
        const parts = requestParts(request.start, request.ms, request.connectMs, now);
        const x0 = x(request.start);
        const xc = x(request.start + parts.connect);
        const xq = x(request.start + parts.connect + parts.query);
        return (
          <g key={index}>
            {parts.connect > 0 ? (
              <rect x={x0} y={y} width={Math.max(0.8, xc - x0)} height={12} fill={COLOR.connect} />
            ) : null}
            {parts.query > 0 ? (
              <rect
                x={xc}
                y={y}
                width={Math.max(0.8, xq - xc - 0.5)}
                height={12}
                fill={COLOR.query}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

function Legend({ y, copy }: { y: number; copy: Copy }) {
  return (
    <g>
      <rect x={X0} y={y - 4} width={8} height={8} fill={COLOR.connect} />
      <Label x={X0 + 12} y={y} anchor="start" size={9}>
        {copy.legend.connect}
      </Label>
      <rect x={X0 + 74} y={y - 4} width={8} height={8} fill={COLOR.query} />
      <Label x={X0 + 86} y={y} anchor="start" size={9}>
        {copy.legend.query}
      </Label>
    </g>
  );
}

function Axis({ y, endMs, copy, x0 = X0 }: { y: number; endMs: number; copy: Copy; x0?: number }) {
  return (
    <g>
      <line x1={x0} x2={X1} y1={y} y2={y} stroke={WIRE} />
      <Label x={x0} y={y + 10} size={9} mono anchor="start">
        0
      </Label>
      <Label x={X1} y={y + 10} size={9} mono anchor="end">
        {duration(endMs, copy)}
      </Label>
    </g>
  );
}

const CONNECT_END =
  Math.ceil(Math.max(...SEQUENTIAL.connect.requests.map((r) => r.start + r.ms)) / 10) * 10;

/** Chapter 1: forty requests, each opening its own connection. */
function ConnectScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * CONNECT_END;
  const p50 = copy.p50(
    duration(num(RUN.connect, "connect_p50_ms"), copy),
    duration(num(RUN.connect, "query_p50_ms"), copy),
  );
  return (
    <Diagram width={WIDTH} height={118} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.connect}
      </Label>
      <Legend y={30} copy={copy} />
      <Label x={X0} y={50} anchor="start" size={10} weight={650}>
        {copy.lanes.connect}
      </Label>
      <RequestLane y={60} items={SEQUENTIAL.connect.requests} endMs={CONNECT_END} now={now} />
      {progress >= 1 ? (
        <Label x={X1} y={50} anchor="end" size={9.5} mono tone="block">
          {p50}
        </Label>
      ) : null}
      <Axis y={88} endMs={CONNECT_END} copy={copy} />
    </Diagram>
  );
}

const POOL_END = 40;

/** Chapter 2: the same requests with a connection per request and through the pool. */
function PoolScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * POOL_END;
  const lanes = [
    { label: copy.lanes.connect, run: SEQUENTIAL.connect, tone: "block" as const },
    { label: copy.lanes.pool, run: SEQUENTIAL.pool, tone: "on" as const },
  ];
  return (
    <Diagram width={WIDTH} height={160} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.pool}
      </Label>
      <Legend y={30} copy={copy} />
      {lanes.map((lane, index) => {
        const y = 60 + index * 44;
        return (
          <g key={lane.label}>
            <Label x={X0} y={y - 10} anchor="start" size={10} weight={650}>
              {lane.label}
            </Label>
            {progress >= 1 ? (
              <Label x={X1} y={y - 10} anchor="end" size={9.5} mono tone={lane.tone}>
                {copy.whole(lane.run.total, duration(lane.run.elapsedMs, copy))}
              </Label>
            ) : null}
            <RequestLane y={y} items={lane.run.requests} endMs={POOL_END} now={now} />
          </g>
        );
      })}
      <Axis y={132} endMs={POOL_END} copy={copy} />
    </Diagram>
  );
}

const CELL = 7;
const BOX_W = 5 * (CELL + 2) + 6;
const BOX_H = 2 * (CELL + 2) + 18;
const INSTANCE_END = Math.ceil(Math.max(...INSTANCES.map((i) => i.atMs)) / 50) * 50 + 50;

/** Chapter 3: twelve instances open their pools; the server refuses past its free slots. */
function InstancesScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * INSTANCE_END;
  const shown = INSTANCES.filter((instance) => instance.atMs <= now);
  const opened = shown.reduce((sum, i) => sum + i.opened, 0);
  const refused = shown.reduce((sum, i) => sum + i.refused, 0);
  const gap = (WIDTH - 2 * X0 - 6 * BOX_W) / 5;
  return (
    <Diagram width={WIDTH} height={140} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.instances}
      </Label>
      {INSTANCES.map((instance, index) => {
        const bx = X0 + (index % 6) * (BOX_W + gap);
        const by = 28 + Math.floor(index / 6) * (BOX_H + 8);
        const isShown = instance.atMs <= now;
        return (
          <g key={instance.name} opacity={isShown ? 1 : 0.35}>
            <rect
              x={bx}
              y={by}
              width={BOX_W}
              height={BOX_H}
              rx={3}
              fill={ROLE_FILL.service}
              stroke={WIRE}
            />
            <Label x={bx + BOX_W / 2} y={by + 8} size={8.5} mono>
              {instance.name}
            </Label>
            {Array.from({ length: POOL_MAX }, (_, cell) => {
              const cx = bx + 3 + (cell % 5) * (CELL + 2);
              const cy = by + 15 + Math.floor(cell / 5) * (CELL + 2);
              const isOpen = isShown && cell < instance.opened;
              const isRefused = isShown && cell >= instance.opened;
              return (
                <rect
                  key={cell}
                  x={cx}
                  y={cy}
                  width={CELL}
                  height={CELL}
                  fill={isOpen ? MUTED : isRefused ? COLOR.refused : PAPER}
                  stroke={isOpen || isRefused ? "none" : WIRE}
                />
              );
            })}
          </g>
        );
      })}
      <Label x={X0} y={126} anchor="start" size={10} mono tone={refused > 0 ? "fail" : "on"}>
        {copy.opened(opened, refused)}
      </Label>
    </Diagram>
  );
}

const STRIP = 22;
/** Left edge of the chapter 4 strips; the gutter before it holds each strip's label. */
const STRIP_X0 = 74;

/** Chapter 4: connections in use and callers waiting, at 150 and 300 requests per second. */
function LittleScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * LITTLE_END_MS;
  const maxWaiting = Math.max(...LITTLE.flatMap((run) => run.samples.map((s) => s.waiting)), 1);
  const x = (at: number) => timeX(LITTLE_END_MS, at, STRIP_X0, X1);
  return (
    <Diagram width={WIDTH} height={214} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.little}
      </Label>
      {LITTLE.map((run, index) => {
        const top = 40 + index * 76;
        const samples = run.samples.filter((s) => s.t <= Math.min(now, LITTLE_END_MS));
        const inUse = samples.map(
          (s) => `${x(s.t)},${top + STRIP - (s.inUse / LITTLE_MAX) * STRIP}`,
        );
        const waitTop = top + STRIP + 6;
        const waiting = samples.map(
          (s) => `${x(s.t)},${waitTop + STRIP - (s.waiting / maxWaiting) * STRIP}`,
        );
        const last = samples.at(-1);
        const isOver = run.offered > LITTLE_MAX;
        return (
          <g key={run.run}>
            <Label x={X0} y={top - 12} anchor="start" size={10} weight={650}>
              {copy.rate(run.rate)}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X1}
                y={top - 12}
                anchor="end"
                size={9.5}
                mono
                tone={isOver ? "block" : "on"}
              >
                {`${copy.little(run.rate, duration(run.holdMs, copy), run.offered.toFixed(1))}, ${
                  isOver ? copy.timeouts(run.timeouts) : copy.meanInUse(run.inUseMean.toFixed(1))
                }`}
              </Label>
            ) : null}
            <rect
              x={STRIP_X0}
              y={top}
              width={X1 - STRIP_X0}
              height={STRIP}
              fill="none"
              stroke={WIRE}
            />
            <line
              x1={STRIP_X0}
              x2={X1}
              y1={top}
              y2={top}
              stroke={INK}
              strokeDasharray="3 2"
              strokeWidth={0.8}
            />
            {samples.length > 1 ? (
              <polyline points={inUse.join(" ")} fill="none" stroke={INK} strokeWidth={1.2} />
            ) : null}
            <Label x={X0} y={top + STRIP / 2} anchor="start" size={8.5}>
              {`${copy.inUse} ${last?.inUse ?? 0}/${LITTLE_MAX}`}
            </Label>
            <rect
              x={STRIP_X0}
              y={waitTop}
              width={X1 - STRIP_X0}
              height={STRIP}
              fill="none"
              stroke={WIRE}
            />
            {samples.length > 1 ? (
              <polyline
                points={waiting.join(" ")}
                fill="none"
                stroke={COLOR.wait}
                strokeWidth={1.2}
              />
            ) : null}
            <Label x={X0} y={waitTop + STRIP / 2} anchor="start" size={8.5}>
              {`${copy.waiting} ${last?.waiting ?? 0}`}
            </Label>
          </g>
        );
      })}
      <line x1={x(now)} x2={x(now)} y1={186} y2={192} stroke={FAINT} strokeWidth={1.6} />
      <Axis y={192} endMs={LITTLE_END_MS} copy={copy} x0={STRIP_X0} />
    </Diagram>
  );
}

const DOT = 3.2;
const COLS = 25;

/** Chapter 5: 200 clients directly and through PgBouncer, and the backends they need. */
function BouncerScene({ copy, progress }: { copy: Copy; progress: number }) {
  const count = Math.round(progress * BOUNCER.clients);
  const rows = [
    {
      label: copy.direct,
      connected: BOUNCER.direct.connected,
      backends: BOUNCER.direct.backends,
      hasBouncer: false,
    },
    {
      label: copy.bouncer,
      connected: BOUNCER.bouncer.connected,
      backends: BOUNCER.bouncer.backends,
      hasBouncer: true,
    },
  ];
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.bouncer}
      </Label>
      {rows.map((row, index) => {
        const top = 42 + index * 66;
        const shown = Math.min(count, BOUNCER.clients);
        const connected = Math.min(shown, row.connected);
        const refused = shown - connected;
        const backends = Math.min(
          row.backends,
          row.hasBouncer ? (shown > 0 ? row.backends : 0) : connected,
        );
        const pgX = 264;
        return (
          <g key={row.label}>
            <Label x={X0} y={top - 12} anchor="start" size={10} weight={650}>
              {row.label}
            </Label>
            <Label
              x={X0 + 112}
              y={top - 12}
              anchor="start"
              size={9.5}
              mono
              tone={refused > 0 ? "fail" : "on"}
            >
              {copy.clients(connected, refused)}
            </Label>
            {Array.from({ length: BOUNCER.clients }, (_, dot) => {
              const cx = X0 + 2 + (dot % COLS) * (DOT + 1.4);
              const cy = top + 2 + Math.floor(dot / COLS) * (DOT + 1.4);
              const isShown = dot < shown;
              const isRefused = isShown && dot >= row.connected;
              return (
                <rect
                  key={dot}
                  x={cx}
                  y={cy}
                  width={DOT}
                  height={DOT}
                  fill={!isShown ? PAPER : isRefused ? COLOR.refused : MUTED}
                  stroke={isShown ? "none" : WIRE}
                  strokeWidth={0.4}
                />
              );
            })}
            {row.hasBouncer ? (
              <g>
                <line x1={128} x2={168} y1={top + 18} y2={top + 18} stroke={WIRE} />
                <rect
                  x={168}
                  y={top + 6}
                  width={64}
                  height={24}
                  rx={3}
                  fill={ROLE_FILL.gate}
                  stroke={WIRE}
                />
                <Label x={200} y={top + 18} size={9} mono>
                  PgBouncer
                </Label>
                {Array.from({ length: BOUNCER.poolSize }, (_, line) => (
                  <line
                    key={line}
                    x1={232}
                    x2={pgX}
                    y1={top + 9 + line * 1.9}
                    y2={top + 9 + line * 1.9}
                    stroke={shown > 0 ? MUTED : WIRE}
                    strokeWidth={0.7}
                  />
                ))}
              </g>
            ) : (
              <line x1={128} x2={pgX} y1={top + 18} y2={top + 18} stroke={WIRE} />
            )}
            <rect
              x={pgX}
              y={top + 4}
              width={X1 - pgX}
              height={28}
              rx={3}
              fill={ROLE_FILL.store}
              stroke={WIRE}
            />
            <Label x={(pgX + X1) / 2} y={top + 13} size={8.5} mono>
              PostgreSQL
            </Label>
            <Label x={(pgX + X1) / 2} y={top + 25} size={9} mono weight={650} tone="on">
              {copy.backends(backends)}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ConnectionPoolingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "connect") return <ConnectScene copy={copy} progress={progress} />;
  if (scene === "pool") return <PoolScene copy={copy} progress={progress} />;
  if (scene === "instances") return <InstancesScene copy={copy} progress={progress} />;
  if (scene === "little") return <LittleScene copy={copy} progress={progress} />;
  return <BouncerScene copy={copy} progress={progress} />;
}
