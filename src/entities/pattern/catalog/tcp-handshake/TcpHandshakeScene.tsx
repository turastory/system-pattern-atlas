import { COPY } from "@/entities/pattern/catalog/tcp-handshake/copy";
import {
  Lifelines,
  lastSent,
  SequenceMessages,
  sequenceY,
  type SequenceLayout,
} from "@/entities/pattern/catalog/tcp-handshake/sequence";
import {
  connectReturnsAt,
  handshakeRun,
  requestsRun,
  RTT_MS,
  synSends,
  timeWaitAt,
} from "@/entities/pattern/catalog/tcp-handshake/simulation";
import {
  BURST_3S,
  BURST_9S,
  burstRow,
  TCP_RUN,
} from "@/entities/pattern/catalog/tcp-handshake/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { TimeBand } from "@/shared/sim/steps";
import {
  TimeAxis,
  TimeRow,
  type TimeMark,
  type TimeScale,
  type TimeSpan,
} from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HOLD_MS = 3000;

/** Chapter 1: SYN, SYN-ACK, ACK with the request, and the response, 50 ms round trip. */
export function HandshakeScene() {
  const copy = COPY[useLocale()];
  const run = handshakeRun(RTT_MS);
  const slowdown = 40;
  const playMs = run.endsAt * slowdown;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const now = Math.min(run.endsAt, time / slowdown);
  const layout: SequenceLayout = { clientX: 110, serverX: 262, top: 44, pxPerMs: 1.7 };
  const ended = time >= playMs;
  const last = lastSent(run.messages, now);
  const footY = sequenceY(layout, run.endsAt) + 28;
  return (
    <Diagram width={WIDTH} height={footY + 12} title={copy.title}>
      <Label x={layout.clientX} y={18} size={11} weight={650} tone="on">
        {copy.client}
      </Label>
      <Label x={layout.serverX} y={18} size={11} weight={650} tone="on">
        {copy.server}
      </Label>
      {[0, RTT_MS, 2 * RTT_MS].map((ms) => (
        <Label key={ms} x={8} y={sequenceY(layout, ms)} anchor="start" size={9.5} mono>
          {copy.ms(ms)}
        </Label>
      ))}
      <Lifelines layout={layout} untilMs={run.endsAt} />
      <SequenceMessages layout={layout} messages={run.messages} now={now} lineSize={10} />
      {ended ? (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={11.5} weight={700} tone="on">
          {copy.handshakeOutcome(connectReturnsAt(run), run.endsAt)}
        </Label>
      ) : last ? (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={10.5} tone="on">
          {copy.sends(last.from, last.lines.join(", "))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 2: three requests on a new connection each, and on one reused connection. */
export function ReuseScene() {
  const copy = COPY[useLocale()];
  const count = 3;
  const fresh = requestsRun(RTT_MS, count, false);
  const reused = requestsRun(RTT_MS, count, true);
  const slowdown = 20;
  const playMs = fresh.endsAt * slowdown;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const now = Math.min(fresh.endsAt, time / slowdown);
  const top = 50;
  const pxPerMs = 0.6;
  const panels = [
    { run: fresh, title: copy.reuse.newConnection, layout: { clientX: 30, serverX: 146 } },
    { run: reused, title: copy.reuse.reused, layout: { clientX: 206, serverX: 322 } },
  ];
  const bottom = top + fresh.endsAt * pxPerMs;
  const legendY = bottom + 50;
  return (
    <Diagram width={WIDTH} height={legendY + 12} title={copy.title}>
      {panels.map(({ run, title, layout }) => {
        const full: SequenceLayout = { ...layout, top, pxPerMs };
        const center = (layout.clientX + layout.serverX) / 2;
        const done = now >= run.endsAt;
        return (
          <g key={title}>
            <Label x={center} y={12} size={10.5} weight={650} tone="on">
              {title}
            </Label>
            <Label x={layout.clientX} y={30} size={9}>
              {copy.client}
            </Label>
            <Label x={layout.serverX} y={30} size={9}>
              {copy.server}
            </Label>
            <Lifelines layout={full} untilMs={fresh.endsAt} />
            <SequenceMessages
              layout={full}
              messages={run.messages}
              now={now}
              weight={1.3}
              packetR={3}
            />
            {done ? (
              <Label
                x={center}
                y={bottom + 24}
                size={12}
                weight={700}
                mono
                tone={run === fresh ? "block" : "on"}
              >
                {`${copy.reuse.total(count)}: ${copy.ms(run.endsAt)}`}
              </Label>
            ) : null}
          </g>
        );
      })}
      <path d={`M60 ${legendY}H78`} stroke={toneColor("probe")} strokeWidth={2} />
      <Label x={84} y={legendY} anchor="start" size={9.5}>
        {copy.reuse.handshake}
      </Label>
      <path d={`M190 ${legendY}H208`} stroke={toneColor("on")} strokeWidth={2} />
      <Label x={214} y={legendY} anchor="start" size={9.5}>
        {copy.reuse.request}
      </Label>
    </Diagram>
  );
}

/**
 * Chapter 3: 300 connections closed one every 100 ms (about the recorded run's pace), each
 * kept 60 s in TIME_WAIT. 100 s of model time over 6 s.
 */
export function TimeWaitScene() {
  const copy = COPY[useLocale()].timeWait;
  const count = TCP_RUN.churn.connections;
  const everyMs = 100;
  const modelMs = 100_000;
  const playMs = 6000;
  const time = useLoopTime(playMs + HOLD_MS, playMs * 0.55);
  const now = (Math.min(time, playMs) / playMs) * modelMs;
  const open = timeWaitAt(now, count, everyMs);
  const cols = 25;
  const cell = 10;
  const gap = 2;
  const gridX = (WIDTH - cols * (cell + gap) + gap) / 2;
  const gridY = 44;
  const rows = Math.ceil(count / cols);
  const gridBottom = gridY + rows * (cell + gap);
  const closing = now < count * everyMs;
  const ended = time >= playMs;
  return (
    <Diagram width={WIDTH} height={gridBottom + 40} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5} weight={650} tone="on">
        {copy.title}
      </Label>
      <Label
        x={WIDTH - 8}
        y={14}
        anchor="end"
        size={13}
        weight={700}
        mono
        tone={open > 0 ? "block" : "on"}
      >
        {copy.counter(open)}
      </Label>
      <Label x={8} y={30} anchor="start" size={10} mono>
        {copy.clock(Math.floor(now / 1000))}
      </Label>
      {Array.from({ length: count }, (_, index) => {
        const closedAt = index * everyMs;
        const waiting = closedAt <= now && now < closedAt + 60_000;
        const x = gridX + (index % cols) * (cell + gap);
        const y = gridY + Math.floor(index / cols) * (cell + gap);
        return (
          <rect
            key={index}
            x={x}
            y={y}
            width={cell}
            height={cell}
            rx={2}
            fill={waiting ? STATE.block.soft : "white"}
            stroke={waiting ? STATE.block.strong : GRID}
            strokeWidth={1}
          />
        );
      })}
      <Label
        x={WIDTH - 8}
        y={gridBottom + 20}
        anchor="end"
        size={ended ? 11.5 : 10.5}
        weight={ended ? 700 : 400}
        tone={ended ? "block" : "on"}
      >
        {ended ? copy.outcome : closing ? copy.closing(count) : copy.waiting}
      </Label>
    </Diagram>
  );
}

/**
 * A row of a recorded burst: waiting for connect() (thin, or dashed blue when the SYN had to be
 * resent), connected but not yet accepted (grey bar), and a dot at the server's first byte.
 */
function burstSpans(
  row: ReturnType<typeof burstRow>,
  now: number,
): { spans: TimeSpan[]; marks: TimeMark[] } {
  const spans: TimeSpan[] = [];
  const marks: TimeMark[] = [];
  const { startMs, connectMs, firstByteMs } = row;
  if (now < startMs) return { spans, marks };
  const connectedAt = startMs + connectMs;
  const doneAt = startMs + firstByteMs;
  const retried = connectMs > 3 * RTT_MS;
  spans.push({
    from: startMs,
    to: Math.min(now, connectedAt),
    tone: retried ? "probe" : "on",
    style: retried ? "dashed" : "thin",
  });
  if (now >= connectedAt && doneAt - connectedAt > 2 * RTT_MS) {
    spans.push({ from: connectedAt, to: Math.min(now, doneAt), tone: "on", style: "bar" });
  }
  if (now >= doneAt) marks.push({ at: doneAt, shape: "dot" });
  return { spans, marks };
}

/** Chapter 4: the recorded 3 s accept() pause, one row per connection. */
export function QueueScene() {
  const copy = COPY[useLocale()].queue;
  const rows = BURST_3S.map(burstRow);
  const endMs = 3500;
  const time = useLoopTime(endMs + HOLD_MS, endMs);
  const now = Math.min(time, endMs);
  const scale: TimeScale = { x: 14, w: 324, maxMs: endMs };
  const top = 44;
  const gap = 4.4;
  const bottom = top + rows.length * gap;
  return (
    <Diagram width={WIDTH} height={bottom + 74} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} weight={650} tone="on">
        {copy.title}
      </Label>
      <TimeBand
        scale={scale}
        from={0}
        to={TCP_RUN.burst3s.stallMs}
        y1={top - 6}
        y2={bottom}
        tone="block"
        opacity={0.08}
      />
      <Label x={scale.x + 4} y={26} anchor="start" size={9.5} tone="block">
        {copy.stall}
      </Label>
      {rows.map((row, index) => {
        const { spans, marks } = burstSpans(row, now);
        if (spans.length === 0) return null;
        return (
          <TimeRow
            key={index}
            scale={scale}
            y={top + index * gap}
            h={3}
            spans={spans}
            marks={marks}
          />
        );
      })}
      <TimeAxis scale={scale} y={bottom + 6} ticks={[0, 1000, 2000, 3000]} size={9.5} />
      <rect x={14} y={bottom + 36} width={14} height={4} rx={1} fill="#c9ccd1" />
      <Label x={32} y={bottom + 38} anchor="start" size={9.5}>
        {copy.queued}
      </Label>
      <path
        d={`M14 ${bottom + 54}H28`}
        stroke={toneColor("probe")}
        strokeWidth={1.3}
        strokeDasharray="3 2.5"
      />
      <Label x={32} y={bottom + 54} anchor="start" size={9.5}>
        {copy.retrying}
      </Label>
      {time >= endMs ? (
        <Label
          x={WIDTH - 8}
          y={bottom + 54}
          anchor="end"
          size={11.5}
          weight={700}
          mono
          tone="block"
        >
          {copy.outcome(TCP_RUN.burst3s.listenOverflows)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** The 9 s pause rows chapter 5 draws: one queued in time, two that resent their SYN. */
export const SYN_ROWS = [1, 18, 10] as const;

/** Chapter 5: SYN retransmissions of three connections from the recorded 9 s pause. */
export function SynScene() {
  const copy = COPY[useLocale()].syn;
  const endMs = 13_000;
  const speed = 3;
  const playMs = endMs / speed;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const now = Math.min(endMs, time * speed);
  const scale: TimeScale = { x: 58, w: 252, maxMs: endMs };
  const top = 56;
  const gap = 34;
  const bottom = top + (SYN_ROWS.length - 1) * gap;
  return (
    <Diagram width={WIDTH} height={bottom + 70} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} weight={650} tone="on">
        {copy.title}
      </Label>
      <TimeBand
        scale={scale}
        from={0}
        to={TCP_RUN.burst9s.stallMs}
        y1={top - 22}
        y2={bottom + 14}
        tone="block"
        opacity={0.08}
      />
      <Label x={scale.x + 4} y={top - 30} anchor="start" size={9.5} tone="block">
        {copy.stall}
      </Label>
      <path d={`M${scale.x} ${top - 22}V${bottom + 14}`} stroke={WIRE} strokeWidth={0.8} />
      {SYN_ROWS.map((index, position) => {
        const row = burstRow(BURST_9S[index]!);
        const { spans, marks } = burstSpans(row, now);
        // Every SYN sent before the one the server answered was dropped.
        const retried = row.connectMs > 3 * RTT_MS;
        const dropped: TimeMark[] = synSends(row.startMs)
          .filter((at) => retried && at <= now && at < row.startMs + row.connectMs - RTT_MS)
          .map((at) => ({ at, shape: "cut", tone: "fail" }));
        const y = top + position * gap;
        const answered = now >= row.startMs + row.firstByteMs;
        return (
          <g key={index}>
            <Label x={8} y={y} anchor="start" size={10} weight={650} mono tone="on">
              {copy.row(index)}
            </Label>
            <TimeRow scale={scale} y={y} h={7} spans={spans} marks={[...dropped, ...marks]} />
            {answered ? (
              <Label x={scale.x + scale.w + 8} y={y} anchor="start" size={9.5} mono tone="on">
                {`${((row.startMs + row.firstByteMs) / 1000).toFixed(1)}s`}
              </Label>
            ) : null}
          </g>
        );
      })}
      <TimeAxis scale={scale} y={bottom + 20} ticks={[0, 3000, 6000, 9000, 12_000]} size={9.5} />
      {time >= playMs ? (
        <Label x={WIDTH - 8} y={bottom + 58} anchor="end" size={11.5} weight={700} tone="probe">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
