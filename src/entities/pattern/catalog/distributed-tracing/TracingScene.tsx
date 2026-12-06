import { COPY } from "@/entities/pattern/catalog/distributed-tracing/copy";
import {
  BATCH,
  batchRun,
  BROKEN,
  endMs,
  simulate,
  SLOW,
} from "@/entities/pattern/catalog/distributed-tracing/simulation";
import {
  HOLD_MS,
  hotSpanId,
  PLAY_SCALE,
  spanSoFar,
  waterfall,
  type Row,
} from "@/entities/pattern/catalog/distributed-tracing/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, STATE, WIRE } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { assemble, selfTimeMs, type Span } from "@/snippets/distributed-tracing/trace";

const WIDTH = 352;
const HEIGHT = 230;

export type TracingSceneId = "waterfall" | "broken" | "links";

/** Model runs drawn as trace waterfalls: one slow request, the same request split, a batch. */
export function TracingScene({ scene }: { readonly scene: TracingSceneId }) {
  if (scene === "waterfall") return <WaterfallScene />;
  if (scene === "broken") return <BrokenScene />;
  return <LinksScene />;
}

const SLOW_SPANS = simulate(SLOW);
const SLOW_END = endMs(SLOW_SPANS);
const SCALE: TimeScale = { x: 166, w: 174, maxMs: 320 };
const ROW_H = 9;

function RowLabels({
  row,
  y,
  isServiceShown,
  isHot,
}: {
  readonly row: Row;
  readonly y: number;
  readonly isServiceShown: boolean;
  readonly isHot: boolean;
}) {
  return (
    <>
      {isServiceShown ? (
        <Label x={8} y={y} anchor="start" size={9} weight={700} tone="on">
          {row.span.service}
        </Label>
      ) : null}
      <Label
        x={60 + row.depth * 5}
        y={y}
        anchor="start"
        size={8.5}
        mono
        tone={isHot ? "block" : "on"}
        weight={isHot ? 700 : 400}
      >
        {row.span.name}
      </Label>
    </>
  );
}

/** Rows of one or more traces from `firstY`, `gap` apart; a span in `hot` turns amber at the end. */
function Rows({
  rows,
  firstY,
  gap,
  now,
  isDone,
  hot,
}: {
  readonly rows: readonly Row[];
  readonly firstY: number;
  readonly gap: number;
  readonly now: number;
  readonly isDone: boolean;
  readonly hot: string;
}) {
  return (
    <>
      {rows.map((row, index) => {
        const y = firstY + index * gap;
        const isHot = isDone && row.span.spanId === hot;
        const span = spanSoFar(row.span, now, isHot ? "block" : "on");
        const previous = rows[index - 1]?.span;
        return (
          <g key={`${row.span.traceId}-${row.span.spanId}`}>
            <RowLabels
              row={row}
              y={y}
              isServiceShown={
                previous?.service !== row.span.service || previous.traceId !== row.span.traceId
              }
              isHot={isHot}
            />
            <path d={`M${SCALE.x} ${y}H${SCALE.x + SCALE.w}`} stroke={GRID} strokeWidth={0.6} />
            {span ? <TimeRow scale={SCALE} y={y} h={ROW_H} spans={[span]} /> : null}
          </g>
        );
      })}
    </>
  );
}

function WaterfallScene() {
  const copy = COPY[useLocale()];
  const play = SLOW_END * PLAY_SCALE;
  const time = useLoopTime(play + HOLD_MS, play);
  const now = time / PLAY_SCALE;
  const isDone = time >= play;
  const rows = waterfall(SLOW_SPANS);
  const hot = hotSpanId(SLOW_SPANS);
  const [trace] = assemble(SLOW_SPANS);
  const fraud = SLOW_SPANS.find((span) => span.spanId === hot)!;
  const lastY = 50 + (rows.length - 1) * 24;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.waterfall.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.waterfall.title}
      </Label>
      <Rows rows={rows} firstY={50} gap={24} now={now} isDone={isDone} hot={hot} />
      <TimeAxis
        scale={SCALE}
        y={lastY + 14}
        ticks={[0, 100, 200, 300]}
        size={8.5}
        format={copy.axis}
      />
      <Label
        x={WIDTH - 8}
        y={HEIGHT - 9}
        anchor="end"
        size={isDone ? 11 : 9.5}
        weight={isDone ? 700 : 400}
        tone={isDone ? "block" : "idle"}
      >
        {isDone
          ? copy.waterfall.outcome(selfTimeMs(trace!, fraud), SLOW_END)
          : copy.waterfall.running}
      </Label>
    </Diagram>
  );
}

const BROKEN_SPANS = simulate(BROKEN);

function BrokenScene() {
  const copy = COPY[useLocale()];
  const play = SLOW_END * PLAY_SCALE;
  const time = useLoopTime(play + HOLD_MS, play);
  const now = time / PLAY_SCALE;
  const isDone = time >= play;
  const rows = waterfall(BROKEN_SPANS);
  const first = rows.filter((row) => row.span.traceId === "t1");
  const second = rows.filter((row) => row.span.traceId === "t2");
  // In the gateway's trace the time sits in orders, which only waits on payments.
  const hot = hotSpanId(BROKEN_SPANS);
  const gap = 19;
  const secondY = 48 + first.length * gap + 26;
  const lastY = secondY + (second.length - 1) * gap;
  const isSecondStarted = now >= second[0]!.span.startMs;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.broken.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.broken.title}
      </Label>
      <Label x={8} y={32} anchor="start" size={9} weight={700} tone="probe">
        {copy.broken.trace(1)}
      </Label>
      <Rows rows={first} firstY={48} gap={gap} now={now} isDone={isDone} hot={hot} />
      {isSecondStarted ? (
        <>
          <path
            d={`M8 ${secondY - 25}H${WIDTH - 8}`}
            stroke={WIRE}
            strokeDasharray="3 3"
            strokeWidth={0.8}
          />
          <Label x={8} y={secondY - 15} anchor="start" size={9} weight={700} tone="block">
            {`${copy.broken.trace(2)} (${copy.broken.newRoot})`}
          </Label>
          <Rows rows={second} firstY={secondY} gap={gap} now={now} isDone={false} hot="" />
        </>
      ) : null}
      <TimeAxis
        scale={SCALE}
        y={lastY + 12}
        ticks={[0, 100, 200, 300]}
        size={8.5}
        format={copy.axis}
      />
      {isDone ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.broken.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}

const BATCH_SPANS = batchRun(BATCH);
const BATCH_END = endMs(BATCH_SPANS);
const LINK_SCALE: TimeScale = { x: 70, w: 270, maxMs: 90 };
const LINK_PLAY_SCALE = 40;

function LinksScene() {
  const copy = COPY[useLocale()];
  const play = BATCH_END * LINK_PLAY_SCALE;
  const time = useLoopTime(play + HOLD_MS, play);
  const now = time / LINK_PLAY_SCALE;
  const isDone = time >= play;
  const traces = assemble(BATCH_SPANS);
  const producers = traces.filter((trace) => trace.traceId.startsWith("p"));
  const consumer = BATCH_SPANS.find((span) => span.links)!;
  const consumerY = 182;
  const producerY = (index: number) => 46 + index * 40;
  const isConsuming = now >= consumer.startMs;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.links.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.links.title}
      </Label>
      {producers.map((trace, index) => {
        const y = producerY(index);
        const [parent, publish] = [
          trace.spans.find((span) => span.name === "GET /orders")!,
          trace.spans.find((span) => span.name === "receipt publish")!,
        ];
        const parentSoFar = spanSoFar(parent, now);
        const publishSoFar = spanSoFar(publish, now, "probe");
        const isWaiting = now >= publish.endMs && !isConsuming;
        return (
          <g key={trace.traceId}>
            <Label x={8} y={y} anchor="start" size={9} weight={700} tone="on">
              {copy.links.producer(index + 1)}
            </Label>
            <path
              d={`M${LINK_SCALE.x} ${y}H${LINK_SCALE.x + LINK_SCALE.w}`}
              stroke={GRID}
              strokeWidth={0.6}
            />
            {parentSoFar ? (
              <TimeRow scale={LINK_SCALE} y={y} h={ROW_H} spans={[parentSoFar]} />
            ) : null}
            {publishSoFar ? (
              <TimeRow scale={LINK_SCALE} y={y + 12} h={6} spans={[publishSoFar]} />
            ) : null}
            {isWaiting && index === producers.length - 1 ? (
              <Label x={timeX(LINK_SCALE, publish.endMs) + 8} y={y + 12} anchor="start" size={8.5}>
                {copy.links.waiting}
              </Label>
            ) : null}
            {isConsuming ? (
              <path
                d={`M${timeX(LINK_SCALE, consumer.startMs) + 4} ${consumerY - 6}L${timeX(LINK_SCALE, publish.endMs)} ${y + 16}`}
                stroke={STATE.probe.strong}
                strokeWidth={1.1}
                strokeDasharray="3 2"
                fill="none"
              />
            ) : null}
          </g>
        );
      })}
      <Label x={8} y={consumerY} anchor="start" size={9} weight={700} tone="on">
        {copy.links.consumer}
      </Label>
      <path
        d={`M${LINK_SCALE.x} ${consumerY}H${LINK_SCALE.x + LINK_SCALE.w}`}
        stroke={GRID}
        strokeWidth={0.6}
      />
      {isConsuming ? (
        <TimeRow scale={LINK_SCALE} y={consumerY} h={ROW_H} spans={[spanSoFar(consumer, now)!]} />
      ) : null}
      {isDone ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="probe">
          {copy.links.outcome(consumer.links!.length)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Exported for tests: the span ids a scene marks, so the story text and the scene agree. */
export const SCENE_SPANS: Record<TracingSceneId, readonly Span[]> = {
  waterfall: SLOW_SPANS,
  broken: BROKEN_SPANS,
  links: BATCH_SPANS,
};
