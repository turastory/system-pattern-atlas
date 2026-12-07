import { COPY } from "@/entities/pattern/catalog/reverse-proxy/copy";
import {
  ADDRESS_READINGS,
  ADDRESSES,
  backendSpans,
  clientCall,
  executions,
  progressAt,
  ROUTED,
  RUN,
  SCENE_TIMING,
  spanMs,
  type Backend,
  type RunId,
  type SceneId,
  type Span,
} from "@/entities/pattern/catalog/reverse-proxy/simulation";
import { backendFill, timeX } from "@/entities/pattern/catalog/reverse-proxy/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, PAPER, STATE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const FOOT_Y = 228;

function Outcome({ text, tone }: { readonly text: string; readonly tone: Tone }) {
  return (
    <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

function Chip({
  x,
  y,
  backend,
  copy,
}: {
  readonly x: number;
  readonly y: number;
  readonly backend: Backend;
  readonly copy: Copy;
}) {
  return (
    <g>
      <rect x={x} y={y - 4} width={8} height={8} rx={1} fill={backendFill(backend)} />
      <Label x={x + 12} y={y} anchor="start" size={8.5} mono tone="on">
        {copy.backend[backend]}
      </Label>
    </g>
  );
}

/* ---------- Route: each HTTPS request and the backend that got it ---------- */

function RouteView({ copy, progress }: { readonly copy: Copy; readonly progress: number }) {
  const shown = Math.floor(progress * ROUTED.length + 1e-9);
  const done = ROUTED.slice(0, shown);
  const a = done.filter((request) => request.backend === "a").length;
  return (
    <>
      <Label x={196} y={24} size={9}>
        {copy.proxyName}
      </Label>
      <Label x={226} y={24} anchor="start" size={8} mono>
        X-Forwarded-Proto
      </Label>
      {ROUTED.map((request, index) => {
        const y = 36 + index * 13.5;
        const isShown = index < shown;
        return (
          <g key={index} opacity={isShown ? 1 : 0.25}>
            <Label x={8} y={y} anchor="start" size={8.5} mono tone={isShown ? "on" : "idle"}>
              {`https://${request.host}${request.path}`}
            </Label>
            <line x1={170} x2={222} y1={y} y2={y} stroke={isShown ? WIRE : GRID} />
            <Label x={226} y={y} anchor="start" size={8} mono>
              {request.proto}
            </Label>
            {isShown ? <Chip x={294} y={y} backend={request.backend} copy={copy} /> : null}
          </g>
        );
      })}
      {progress >= 1 ? <Outcome text={copy.outcome.route(a, done.length - a)} tone="on" /> : null}
    </>
  );
}

/* ---------- Client address: what the backend saw, twice ---------- */

function AddressView({ copy, progress }: { readonly copy: Copy; readonly progress: number }) {
  return (
    <>
      {ADDRESS_READINGS.map((reading, index) => {
        const top = 28 + index * 94;
        const local = Math.min(1, Math.max(0, (progress - index * 0.45) / 0.4));
        if (local <= 0) return null;
        const lines = [
          { label: copy.sent, value: reading.sent === "-" ? copy.none : reading.sent },
          { label: copy.received, value: reading.received.replaceAll(",", ", ") },
          { label: copy.peer, value: `${reading.peer} (${copy.proxyName})` },
        ];
        const isForged = reading.leftmost !== ADDRESSES.client;
        return (
          <g key={index}>
            <Label x={8} y={top} anchor="start" size={9.5} weight={650} tone="on">
              {copy.request(index + 1)}
            </Label>
            {lines.map((line, lineIndex) =>
              local >= (lineIndex + 1) / 5 ? (
                <g key={line.label}>
                  <Label x={16} y={top + 15 + lineIndex * 13} anchor="start" size={9}>
                    {line.label}
                  </Label>
                  <Label
                    x={150}
                    y={top + 15 + lineIndex * 13}
                    anchor="start"
                    size={9}
                    mono
                    tone="on"
                  >
                    {line.value}
                  </Label>
                </g>
              ) : null,
            )}
            {local >= 0.8 ? (
              <g>
                <rect
                  x={16}
                  y={top + 50}
                  width={156}
                  height={16}
                  rx={2}
                  fill={isForged ? STATE.fail.soft : PAPER}
                  stroke={isForged ? STATE.fail.strong : WIRE}
                />
                <Label
                  x={22}
                  y={top + 58}
                  anchor="start"
                  size={9}
                  mono
                  tone={isForged ? "fail" : "on"}
                >
                  {`${copy.leftmost} ${reading.leftmost}`}
                </Label>
                <rect
                  x={180}
                  y={top + 50}
                  width={164}
                  height={16}
                  rx={2}
                  fill={STATE.probe.soft}
                  stroke={STATE.probe.strong}
                />
                <Label x={186} y={top + 58} anchor="start" size={9} mono tone="probe">
                  {`${copy.trusted} ${reading.trusted}`}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
      {progress >= 1 ? <Outcome text={copy.outcome.spoofed} tone="fail" /> : null}
    </>
  );
}

/* ---------- Spans on a time axis ---------- */

const X0 = 96;
const X1 = 340;
const AXIS_Y = 200;

interface Lane {
  readonly label: string;
  readonly y: number;
  /** Spans, each optionally in its own colour and offset from the lane line. */
  readonly spans: readonly (Span & { readonly color?: string; readonly dy?: number })[];
  readonly color: string;
  /** Text after the lane's last span once it ends, e.g. the status. */
  readonly end?: { readonly text: string; readonly tone: Tone };
}

function SpanLanes({
  lanes,
  groups,
  endMs,
  now,
  deadlineMs,
  copy,
}: {
  readonly lanes: readonly Lane[];
  readonly groups: readonly { readonly label: string; readonly y: number }[];
  readonly endMs: number;
  readonly now: number;
  readonly deadlineMs?: number;
  readonly copy: Copy;
}) {
  const x = (at: number) => timeX(endMs, at, X0, X1);
  return (
    <>
      {deadlineMs !== undefined ? (
        <g>
          <line
            x1={x(deadlineMs)}
            x2={x(deadlineMs)}
            y1={30}
            y2={AXIS_Y}
            stroke={STATE.block.strong}
            strokeDasharray="3 3"
          />
          <Label x={x(deadlineMs) + 4} y={24} anchor="start" size={9} mono tone="block">
            {copy.deadline}
          </Label>
        </g>
      ) : null}
      {groups.map((group) => (
        <Label key={group.label} x={8} y={group.y} anchor="start" size={9.5} weight={650} tone="on">
          {group.label}
        </Label>
      ))}
      {lanes.map((lane, index) => {
        const last = lane.spans.toSorted((p, q) => p.end - q.end).at(-1);
        return (
          <g key={index}>
            <Label x={X0 - 6} y={lane.y} anchor="end" size={9}>
              {lane.label}
            </Label>
            {lane.spans.map((span, spanIndex) =>
              span.start <= now ? (
                <rect
                  key={spanIndex}
                  x={x(span.start)}
                  y={lane.y - 4 + (span.dy ?? 0)}
                  width={Math.max(2, x(Math.min(span.end, now)) - x(span.start))}
                  height={span.dy === undefined ? 8 : 5}
                  rx={1}
                  fill={span.end <= now ? (span.color ?? lane.color) : FAINT}
                />
              ) : null,
            )}
            {lane.end && last && last.end <= now ? (
              <Label
                x={Math.min(x(last.end) + 4, X1 - 2)}
                y={lane.y}
                anchor={x(last.end) + 4 > X1 - 30 ? "end" : "start"}
                size={9}
                mono
                weight={650}
                tone={lane.end.tone}
              >
                {lane.end.text}
              </Label>
            ) : null}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={AXIS_Y + 9} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 9} anchor="end" size={9} mono>
        {copy.seconds(String(endMs / 1000))}
      </Label>
    </>
  );
}

function statusTone(status: number): Tone {
  return status >= 500 ? "fail" : "probe";
}

function callLane(run: RunId, label: string, y: number): Lane {
  const call = clientCall(run);
  return {
    label,
    y,
    spans: [call],
    color: statusTone(call.status) === "fail" ? STATE.fail.strong : STATE.probe.strong,
    end: { text: String(call.status), tone: statusTone(call.status) },
  };
}

function backendLane(run: RunId, backend: Backend, label: string, y: number): Lane {
  return { label, y, spans: backendSpans(run, backend), color: backendFill(backend) };
}

function BufferView({ copy, progress }: { readonly copy: Copy; readonly progress: number }) {
  const endMs = 5_500;
  const runs = [
    { run: RUN.bufferOn, key: "on", y: 46 },
    { run: RUN.bufferOff, key: "off", y: 122 },
  ] as const;
  const lanes = runs.flatMap(({ run, y }) => [
    { label: copy.lanes.client, y: y + 18, spans: [clientCall(run)], color: STATE.probe.strong },
    {
      ...backendLane(run, "a", copy.lanes.a, y + 38),
      end: {
        text: copy.ms(Math.round(spanMs(backendSpans(run, "a")[0]!))),
        tone: "on" as Tone,
      },
    },
  ]);
  const [on, off] = runs.map(({ run }) => Math.round(spanMs(backendSpans(run, "a")[0]!)));
  return (
    <>
      <SpanLanes
        lanes={lanes}
        groups={runs.map(({ key, y }) => ({ label: copy.rows[key]!, y }))}
        endMs={endMs}
        now={progress * endMs}
        copy={copy}
      />
      {progress >= 1 ? <Outcome text={copy.outcome.buffer(on!, off!)} tone="probe" /> : null}
    </>
  );
}

function TimeoutView({ copy, progress }: { readonly copy: Copy; readonly progress: number }) {
  const endMs = 3_500;
  const lanes = [
    callLane(RUN.timeout, copy.lanes.client, 80),
    {
      ...backendLane(RUN.timeout, "a", copy.lanes.a, 120),
      end: {
        text: copy.seconds((spanMs(backendSpans(RUN.timeout, "a")[0]!) / 1000).toFixed(1)),
        tone: "on" as Tone,
      },
    },
  ];
  return (
    <>
      <SpanLanes
        lanes={lanes}
        groups={[{ label: copy.rows.get!, y: 56 }]}
        endMs={endMs}
        now={progress * endMs}
        deadlineMs={1_000}
        copy={copy}
      />
      {progress >= 1 ? <Outcome text={copy.outcome.timeout} tone="fail" /> : null}
    </>
  );
}

function RetryView({ copy, progress }: { readonly copy: Copy; readonly progress: number }) {
  const endMs = 3_500;
  const runs = [
    { run: RUN.retryGet, key: "get", y: 40 },
    { run: RUN.retryPost, key: "post", y: 92 },
    { run: RUN.retryUnsafe, key: "unsafe", y: 144 },
  ] as const;
  const lanes = runs.flatMap(({ run, y }) => [
    callLane(run, copy.lanes.client, y + 12),
    {
      label: `${copy.lanes.a}, ${copy.lanes.b}`,
      y: y + 28,
      spans: [
        ...backendSpans(run, "a").map((span) => ({ ...span, color: backendFill("a"), dy: -2 })),
        ...backendSpans(run, "b").map((span) => ({ ...span, color: backendFill("b"), dy: 5 })),
      ],
      color: INK,
      end: { text: copy.runs(executions(run)), tone: "on" as Tone },
    },
  ]);
  return (
    <>
      <SpanLanes
        lanes={lanes}
        groups={runs.map(({ key, y }) => ({ label: copy.rows[key]!, y }))}
        endMs={endMs}
        now={progress * endMs}
        deadlineMs={1_000}
        copy={copy}
      />
      {progress >= 1 ? (
        <Outcome text={copy.outcome.retry(executions(RUN.retryUnsafe))} tone="fail" />
      ) : null}
    </>
  );
}

/** One chapter's scene: a recorded run of nginx in front of two backends. */
export function ReverseProxyScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = progressAt(elapsed);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      {id === "route" ? <RouteView copy={copy} progress={progress} /> : null}
      {id === "client-ip" ? <AddressView copy={copy} progress={progress} /> : null}
      {id === "buffer" ? <BufferView copy={copy} progress={progress} /> : null}
      {id === "timeout" ? <TimeoutView copy={copy} progress={progress} /> : null}
      {id === "retry" ? <RetryView copy={copy} progress={progress} /> : null}
    </Diagram>
  );
}
