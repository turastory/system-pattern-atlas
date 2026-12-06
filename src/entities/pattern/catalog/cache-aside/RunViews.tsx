import type { ViewCopy } from "@/entities/pattern/catalog/cache-aside/copy";
import {
  axisEnd,
  labelSides,
  laneYs,
  timeX,
  type BarsRun,
  type BurstRun,
  type CacheRun,
  type LanesRun,
  type MarkTone,
} from "@/entities/pattern/catalog/cache-aside/stage";
import { clampCenter, textWidth } from "@/entities/pattern/catalog/network-partition/stage";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, STATE, toneColor, WIRE } from "@/shared/sim/palette";

/** Scene size: about twice the card thumbnail, like the other story scenes. */
export const VIEW = { width: 352, height: 238 } as const;
const X0 = 62;
const X1 = 340;
const AXIS_Y = 198;
const FOOT_Y = 230;
const LABEL_SIZE = 10;
const SPAN_SIZE = 8;
const SPAN_HEIGHT = 13;

const ROLE = { client: "client", cache: "cache", store: "store" } as const;

function spanFill(tone: MarkTone) {
  return tone === "on" ? "white" : STATE[tone].soft;
}

function TimeAxis({ endMs, now, ended, copy }: AxisProps) {
  const end = axisEnd(endMs);
  return (
    <g>
      {!ended ? (
        <line
          x1={timeX(endMs, now, X0, X1)}
          x2={timeX(endMs, now, X0, X1)}
          y1={AXIS_Y - 6}
          y2={AXIS_Y}
          stroke={FAINT}
          strokeWidth={1.6}
        />
      ) : null}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={AXIS_Y + 12} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 12} anchor="end" size={9} mono>
        {copy.seconds(end.value, end.unit)}
      </Label>
    </g>
  );
}

interface AxisProps {
  readonly endMs: number;
  readonly now: number;
  readonly ended: boolean;
  readonly copy: ViewCopy;
}

/** Readers, writers, the cache and the database on lanes; values as spans, reads as ticks. */
function LanesView({ run, now, ended, copy }: ViewProps<LanesRun>) {
  const x = (at: number) => timeX(run.endMs, at, X0, X1);
  const five = run.lanes.length > 4;
  const ys = laneYs(run.lanes.length, five ? 38 : 46, five ? 170 : 162);
  const yOf = (lane: string) => ys[run.lanes.findIndex((item) => item.id === lane)] ?? 0;
  const isClient = (lane: string) => run.lanes.find((item) => item.id === lane)?.role === "client";
  const staleText = (() => {
    const ms = run.staleTo - run.staleFrom;
    const value = ms >= 1000 ? axisEnd(ms) : { value: ms.toFixed(0), unit: "ms" as const };
    return `${copy.stale} ${copy.seconds(value.value, value.unit)}`;
  })();

  // A span's value is written once the span has been drawn past the text.
  const spanTexts = run.spans.map((span) => {
    const text = copy.span[span.label] ?? span.label;
    const width = textWidth(text, SPAN_SIZE);
    const center = (x(span.from) + x(span.to)) / 2;
    const fits = width + 4 <= x(span.to) - x(span.from);
    const shown = fits && x(Math.min(span.to, now)) >= center + width / 2 + 2;
    return { text, width, center, shown };
  });
  const gapsOf = (lane: string) =>
    run.spans.flatMap((span, index) => {
      const label = spanTexts[index]!;
      return span.lane === lane && label.shown
        ? [[label.center - label.width / 2 - 1.5, label.center + label.width / 2 + 1.5] as const]
        : [];
    });
  const labelled = run.marks
    .filter((mark) => mark.text !== undefined)
    .toSorted((a, b) => a.at - b.at);
  const sides = labelSides(
    labelled.map((mark) => {
      const width = textWidth(mark.text!, LABEL_SIZE);
      const y = yOf(mark.lane);
      return {
        x: clampCenter(x(mark.at), width, X0, X1),
        width,
        above: y - 14,
        below: y + (isClient(mark.lane) ? 16 : 15),
      };
    }),
    LABEL_SIZE,
  );
  const sideOf = (mark: (typeof run.marks)[number]) => sides[labelled.indexOf(mark)];

  return (
    <g>
      {run.lanes.map((lane) => (
        <TxLane
          key={lane.id}
          x={8}
          y={yOf(lane.id)}
          w={X1 - 8}
          label={copy.lane[lane.id] ?? lane.id}
          role={ROLE[lane.role]}
          chipWidth={48}
          fontSize={10}
          gaps={gapsOf(lane.id)}
        />
      ))}

      {run.spans.map((span, index) => {
        if (now < span.from) return null;
        const y = yOf(span.lane);
        const from = x(span.from);
        const width = Math.max(1, x(Math.min(span.to, now)) - from);
        const label = spanTexts[index]!;
        const solid = span.tone !== "block";
        return (
          <g key={index}>
            <rect
              x={from}
              y={y - SPAN_HEIGHT / 2}
              width={width}
              height={SPAN_HEIGHT}
              rx={solid ? 3 : 0}
              fill={spanFill(span.tone)}
              stroke={toneColor(span.tone)}
              strokeWidth={solid ? 1.1 : 0.8}
              strokeDasharray={solid ? undefined : "3 2"}
            />
            {label.shown ? (
              <Label
                x={label.center}
                y={y + 0.5}
                size={SPAN_SIZE}
                mono
                weight={650}
                tone={span.tone}
              >
                {label.text}
              </Label>
            ) : null}
          </g>
        );
      })}

      {run.lanes.map((lane) => {
        const marks = run.marks.filter((mark) => mark.lane === lane.id);
        const y = yOf(lane.id);
        return marks.map((mark, index) => {
          if (now < mark.at) return null;
          const at = x(mark.at);
          const side = mark.text === undefined ? undefined : sideOf(mark);
          return (
            <g key={`${lane.id}-${index}`}>
              <line
                x1={at}
                x2={at}
                y1={y - 6}
                y2={y + 6}
                stroke={toneColor(mark.tone)}
                strokeWidth={mark.text === undefined ? 1.1 : 1.6}
              />
              {mark.text !== undefined ? (
                <Label
                  x={clampCenter(at, textWidth(mark.text, LABEL_SIZE), X0, X1)}
                  y={side === "below" ? y + (isClient(lane.id) ? 16 : 15) : y - 14}
                  size={LABEL_SIZE}
                  mono
                  weight={650}
                  tone={mark.tone}
                >
                  {mark.text}
                </Label>
              ) : null}
            </g>
          );
        });
      })}

      {now >= run.staleFrom ? (
        <rect
          x={x(run.staleFrom)}
          y={AXIS_Y - 4}
          width={Math.max(1.5, x(Math.min(now, run.staleTo)) - x(run.staleFrom))}
          height={4}
          fill={STATE.fail.strong}
        />
      ) : null}
      {now >= run.staleTo ? (
        <Label
          x={clampCenter(
            (x(run.staleFrom) + x(run.staleTo)) / 2,
            textWidth(staleText, 9),
            X0 + 10,
            X1 - textWidth(copy.seconds(axisEnd(run.endMs).value, axisEnd(run.endMs).unit), 9) - 6,
          )}
          y={AXIS_Y + 12}
          size={9}
          mono
          weight={650}
          tone="fail"
        >
          {staleText}
        </Label>
      ) : null}
      <TimeAxis endMs={run.endMs} now={now} ended={ended} copy={copy} />
    </g>
  );
}

const BAR_X0 = 44;
const BAR_X1 = 340;
const BAR_BASE = 178;
const BAR_TOP = 52;

/** y of the ratio label above a bar, moved above the 100% line when it would sit on it. */
const ratioLabelY = (y: number) => (Math.abs(y - BAR_TOP) < 9 ? BAR_TOP - 9 : y);

/** Hit ratio per group of reads, one bar per group, drawn as the run reaches it. */
function BarsView({ run, progress, copy }: ViewProps<BarsRun>) {
  const slot = (BAR_X1 - BAR_X0) / run.ratios.length;
  const shown = Math.ceil(progress * run.ratios.length);
  const height = (ratio: number) => ratio * (BAR_BASE - BAR_TOP);
  const last = run.ratios[Math.max(0, shown - 1)] ?? 0;
  return (
    <g>
      <Label x={8} y={30} anchor="start" size={10}>
        {copy.hitRatio}
      </Label>
      <Label x={BAR_X1} y={30} anchor="end" size={10} mono weight={650} tone="block">
        {copy.dbCalls(progress >= 1 ? run.dbCalls : 0)}
      </Label>
      <line x1={BAR_X0} x2={BAR_X1} y1={BAR_TOP} y2={BAR_TOP} stroke={WIRE} strokeDasharray="2 3" />
      <Label x={BAR_X0 - 4} y={BAR_TOP} anchor="end" size={9} mono>
        100%
      </Label>
      <Label x={BAR_X0 - 4} y={BAR_BASE} anchor="end" size={9} mono>
        0
      </Label>
      {run.ratios.slice(0, shown).map((ratio, index) => (
        <rect
          key={index}
          x={BAR_X0 + index * slot + 3}
          y={BAR_BASE - height(ratio)}
          width={slot - 6}
          height={height(ratio)}
          fill={STATE.probe.soft}
          stroke={STATE.probe.strong}
          strokeWidth={1}
        />
      ))}
      {shown > 0 ? (
        <Label
          x={clampCenter(BAR_X0 + (shown - 0.5) * slot, textWidth("100%", 10), BAR_X0, BAR_X1)}
          y={ratioLabelY(BAR_BASE - height(last) - 9)}
          size={10}
          mono
          weight={700}
          tone="probe"
        >
          {`${Math.round(last * 100)}%`}
        </Label>
      ) : null}
      <line x1={BAR_X0} x2={BAR_X1} y1={BAR_BASE} y2={BAR_BASE} stroke={WIRE} strokeWidth={1} />
      <Label x={(BAR_X0 + BAR_X1) / 2} y={BAR_BASE + 11} size={9}>
        {copy.reads(run.perBar)}
      </Label>
      {progress >= 1 ? (
        <g>
          <Label x={BAR_X0} y={206} anchor="start" size={10} mono weight={650} tone="probe">
            {copy.hitP50(run.hitP50)}
          </Label>
          <Label x={BAR_X1} y={206} anchor="end" size={10} mono weight={650} tone="block">
            {copy.missP50(run.missP50)}
          </Label>
        </g>
      ) : null}
    </g>
  );
}

const BURST_TOP = 40;
const BURST_BOTTOM = 186;

/** One row per database query (solid) or per reader waiting for another's query (dashed). */
function BurstView({ run, now, ended, copy }: ViewProps<BurstRun>) {
  const x = (at: number) => timeX(run.endMs, at, X0, X1);
  const step = (BURST_BOTTOM - BURST_TOP) / run.rows.length;
  const started = run.rows.filter((row) => row.kind === "load" && row.from <= now).length;
  return (
    <g>
      <Label x={8} y={30} anchor="start" size={10}>
        {copy.queries}
      </Label>
      <Label x={X1} y={30} anchor="end" size={10} mono weight={650} tone="block">
        {copy.dbCalls(ended ? run.dbCalls : started)}
      </Label>
      {run.rows.map((row, index) => {
        if (now < row.from) return null;
        const y = BURST_TOP + index * step + step / 2;
        const from = x(row.from);
        const width = Math.max(1, x(Math.min(row.to, now)) - from);
        return row.kind === "load" ? (
          <rect
            key={index}
            x={from}
            y={y - Math.min(1.4, step / 2 - 0.2)}
            width={width}
            height={Math.min(2.8, step - 0.4)}
            fill={STATE.block.strong}
          />
        ) : (
          <line
            key={index}
            x1={from}
            x2={from + width}
            y1={y}
            y2={y}
            stroke={FAINT}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
        );
      })}
      <TimeAxis endMs={run.endMs} now={now} ended={ended} copy={copy} />
    </g>
  );
}

interface ViewProps<R> {
  readonly run: R;
  /** Run time shown. */
  readonly now: number;
  /** Share of the loop's play part done, 0 to 1. */
  readonly progress: number;
  readonly ended: boolean;
  readonly copy: ViewCopy;
}

/** A recorded cache run with its header and, once it has played, its outcome. */
export function RunView({
  run,
  progress,
  title,
  header,
  outcome,
  outcomeTone,
  copy,
}: {
  readonly run: CacheRun;
  readonly progress: number;
  readonly title: string;
  readonly header: string;
  readonly outcome: string;
  readonly outcomeTone: "probe" | "fail";
  readonly copy: ViewCopy;
}) {
  const ended = progress >= 1;
  const endMs = run.kind === "bars" ? 1 : run.endMs;
  const props = { now: progress * endMs, progress, ended, copy };
  return (
    <Diagram width={VIEW.width} height={VIEW.height} title={title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {header}
      </Label>
      {run.kind === "lanes" ? <LanesView run={run} {...props} /> : null}
      {run.kind === "bars" ? <BarsView run={run} {...props} /> : null}
      {run.kind === "burst" ? <BurstView run={run} {...props} /> : null}
      {ended ? (
        <Label
          x={VIEW.width - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={outcomeTone}
        >
          {outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
