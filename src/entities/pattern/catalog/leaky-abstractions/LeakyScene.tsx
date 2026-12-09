import { COPY } from "@/entities/pattern/catalog/leaky-abstractions/copy";
import { RECORDED } from "@/entities/pattern/catalog/leaky-abstractions/recordedRuns";
import {
  LOSS_RATES,
  SCENE_STREAM,
  SCENE_TIMING,
  type SceneId,
  sceneStream,
  streamReport,
  streamRun,
} from "@/entities/pattern/catalog/leaky-abstractions/simulation";
import {
  EMPTY_COLOR,
  FAST_COLOR,
  filledCells,
  grouped,
  LOST_COLOR,
  oneDecimal,
  SLOW_COLOR,
} from "@/entities/pattern/catalog/leaky-abstractions/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** A lost packet: a cross at (x, y). */
function Cross({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={LOST_COLOR} strokeWidth={1.6} strokeLinecap="round">
      <line x1={x - 2.6} x2={x + 2.6} y1={y - 2.6} y2={y + 2.6} />
      <line x1={x - 2.6} x2={x + 2.6} y1={y + 2.6} y2={y - 2.6} />
    </g>
  );
}

const T0 = 70;
const T1 = 262;
const STREAM_Y = 46;
const STREAM_H = 17;

/** Chapter 1: eight messages; lost data or acknowledgements are sent again after a timeout. */
function StreamScene({ copy, progress }: { copy: Copy; progress: number }) {
  const result = sceneStream();
  const oneWay = 20;
  const nowMs = clamp(progress / 0.85) * SCENE_STREAM.axisMs;
  const isDone = progress >= 0.85;
  const x = (ms: number) => T0 + (Math.min(ms, nowMs) / SCENE_STREAM.axisMs) * (T1 - T0);
  const line = (from: number, to: number, y: number, color: string, dash?: string) =>
    nowMs > from ? (
      <line
        x1={x(from)}
        x2={x(to)}
        y1={y}
        y2={y}
        stroke={color}
        strokeWidth={1.6}
        strokeDasharray={dash}
        strokeLinecap="round"
      />
    ) : null;
  const bottom = STREAM_Y + result.messages.length * STREAM_H;
  return (
    <Diagram width={WIDTH} height={bottom + 22} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.stream}
      </Label>
      {result.messages.map((message, row) => {
        const y = STREAM_Y + row * STREAM_H;
        return (
          <g key={message.seq}>
            <Label x={X0} y={y + 3.5} anchor="start" size={9} mono tone="on">
              {copy.message(message.seq + 1)}
            </Label>
            {message.transmissions.map((t, i) => {
              const next = message.transmissions[i + 1]?.startMs;
              const dataEnd = t.dataArrived ? t.startMs + oneWay : t.startMs + oneWay / 2;
              const ackEnd = t.ackArrived ? dataEnd + oneWay : dataEnd + oneWay / 2;
              const end = t.dataArrived ? ackEnd : dataEnd;
              return (
                <g key={i}>
                  {line(t.startMs, dataEnd, y - 2.6, FAST_COLOR)}
                  {!t.dataArrived && nowMs >= dataEnd ? <Cross x={x(dataEnd)} y={y - 2.6} /> : null}
                  {t.dataArrived ? line(dataEnd, ackEnd, y + 2.6, FAST_COLOR) : null}
                  {t.dataArrived && !t.ackArrived && nowMs >= ackEnd ? (
                    <Cross x={x(ackEnd)} y={y + 2.6} />
                  ) : null}
                  {next !== undefined ? line(end, next, y, SLOW_COLOR, "3 2") : null}
                </g>
              );
            })}
            {message.latencyMs !== undefined && nowMs >= message.latencyMs ? (
              <Label
                x={X1}
                y={y + 3.5}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={message.transmissions.length > 1 ? "block" : "on"}
              >
                {copy.acked(String(message.latencyMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {isDone ? (
        <Label x={X0} y={bottom + 10} anchor="start" size={9.5} mono weight={700} tone="probe">
          {copy.received(result.received.map((seq) => seq + 1).join(" "))}
        </Label>
      ) : null}
    </Diagram>
  );
}

const BAR_X = 70;
const BAR_W = 160;

/** Chapter 2: p99 latency of 1,000 messages by loss rate; heavy loss breaks the stream. */
function LossScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = LOSS_RATES.map((loss) => ({
    loss,
    report: streamReport(loss),
    run: streamRun(loss),
  }));
  const maxMs = 700;
  return (
    <Diagram width={WIDTH} height={36 + rows.length * 26} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.loss}
      </Label>
      {rows.map(({ loss, report, run }, index) => {
        const y = 32 + index * 26;
        const t = clamp((progress * 1.25 - index / rows.length) * rows.length);
        const isBroken = report.broken;
        return (
          <g key={loss} opacity={t > 0 ? 1 : 0.3}>
            <Label x={X0} y={y + 8} anchor="start" size={9.5} mono tone="on">
              {copy.loss(String(loss * 100))}
            </Label>
            {isBroken ? (
              <rect
                x={BAR_X}
                y={y}
                width={BAR_W * 0.5 * t}
                height={10}
                fill={LOST_COLOR}
                opacity={0.25}
              />
            ) : (
              <rect
                x={BAR_X}
                y={y}
                width={Math.max(1, (report.p99Ms / maxMs) * BAR_W * t)}
                height={10}
                fill={loss === 0 ? FAST_COLOR : SLOW_COLOR}
              />
            )}
            {t >= 1 ? (
              <Label
                x={X1}
                y={y + 8}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={isBroken ? "fail" : loss === 0 ? "on" : "block"}
              >
                {isBroken
                  ? run.brokenAtSeq === 0
                    ? copy.neverArrived
                    : copy.broken(report.acknowledged)
                  : copy.p99(String(report.p99Ms))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const CELL = 9;
const CELLS = 8;

function Grid({
  x,
  y,
  share,
  order,
  color,
}: {
  x: number;
  y: number;
  share: number;
  order: "rows" | "columns";
  color: string;
}) {
  const cells = filledCells(CELLS, share, order);
  return (
    <g>
      {cells.flatMap((row, r) =>
        row.map((isFilled, c) => (
          <rect
            key={`${r}-${c}`}
            x={x + c * CELL}
            y={y + r * CELL}
            width={CELL - 1.5}
            height={CELL - 1.5}
            fill={isFilled ? color : "none"}
            stroke={isFilled ? color : EMPTY_COLOR}
            strokeWidth={0.6}
          />
        )),
      )}
    </g>
  );
}

/** Chapter 3: the same matrix read along rows and down columns, filling at the measured speeds. */
function ArrayScene({ copy, progress }: { copy: Copy; progress: number }) {
  const largest = RECORDED.sums.at(-1)!;
  const play = clamp(progress / 0.85);
  const rowsShare = clamp(play / (largest.rowsUs / largest.columnsUs));
  const gridY = 30;
  const leftX = 56;
  const rightX = 222;
  const labelY = gridY + CELLS * CELL + 14;
  return (
    <Diagram width={WIDTH} height={labelY + 22 + RECORDED.sums.length * 15} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.array}
      </Label>
      <Grid x={leftX} y={gridY} share={rowsShare} order="rows" color={FAST_COLOR} />
      <Grid x={rightX} y={gridY} share={play} order="columns" color={SLOW_COLOR} />
      <Label x={leftX + (CELLS * CELL) / 2} y={labelY} size={9.5} mono weight={700} tone="on">
        {copy.rows}
      </Label>
      <Label x={rightX + (CELLS * CELL) / 2} y={labelY} size={9.5} mono weight={700} tone="block">
        {copy.columns}
      </Label>
      {RECORDED.sums.map((sum, index) => {
        const y = labelY + 20 + index * 15;
        const isShown = progress >= 0.85 || (index === RECORDED.sums.length - 1 && play >= 1);
        return isShown ? (
          <g key={sum.n}>
            <Label x={X0} y={y} anchor="start" size={9} mono>
              {copy.size(sum.n, oneDecimal(sum.mib))}
            </Label>
            <Label x={150} y={y} anchor="start" size={9} mono tone="on">
              {`${copy.us(grouped(sum.rowsUs))} / ${copy.us(grouped(sum.columnsUs))}`}
            </Label>
            <Label x={X1} y={y} anchor="end" size={9} mono weight={700} tone="block">
              {copy.times(sum.ratio.toFixed(2))}
            </Label>
          </g>
        ) : null;
      })}
    </Diagram>
  );
}

/** Chapter 4: the plain query searches the index, the unary + scans the table. */
function SqlScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { byCustomer, byCustomerPlus } = RECORDED.sql;
  const rows = [
    { label: copy.planLabel.plain, run: byCustomer, color: FAST_COLOR, tone: "on" as const },
    { label: copy.planLabel.plus, run: byCustomerPlus, color: SLOW_COLOR, tone: "block" as const },
  ];
  const max = byCustomerPlus.medianMs;
  return (
    <Diagram width={WIDTH} height={152} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.sql}
      </Label>
      {rows.map((row, index) => {
        const y = 34 + index * 52;
        const t = clamp((progress * 1.2 - index * 0.4) / 0.4);
        return (
          <g key={row.label}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono weight={700} tone="on">
              {`WHERE ${row.label}`}
            </Label>
            <Label x={X0} y={y + 14} anchor="start" size={9} mono>
              {row.run.plan}
            </Label>
            <rect
              x={X0}
              y={y + 21}
              width={Math.max(1.5, (row.run.medianMs / max) * 250 * t)}
              height={10}
              fill={row.color}
            />
            {t >= 1 ? (
              <Label x={X1} y={y + 30} anchor="end" size={9} mono weight={700} tone={row.tone}>
                {copy.ms(row.run.medianMs.toFixed(4))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {progress >= 0.85 ? (
        <Label x={X0} y={144} anchor="start" size={9.5} mono weight={700} tone="probe">
          {copy.sameRows(RECORDED.sql.rows / RECORDED.sql.customers)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 5: each leak as a ratio of costs for the same result. */
function SummaryScene({ copy, progress }: { copy: Copy; progress: number }) {
  const largest = RECORDED.sums.at(-1)!;
  const { byCustomer, byCustomerPlus } = RECORDED.sql;
  const rows = [
    { key: "stream", ratio: streamReport(0.1).p99Ms / streamReport(0).p99Ms },
    { key: "array", ratio: largest.columnsUs / largest.rowsUs },
    { key: "sql", ratio: byCustomerPlus.medianMs / byCustomer.medianMs },
  ] as const;
  const max = Math.max(...rows.map((row) => row.ratio));
  return (
    <Diagram width={WIDTH} height={30 + rows.length * 36} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.summary}
      </Label>
      {rows.map((row, index) => {
        const y = 32 + index * 36;
        const t = clamp((progress * 1.25 - index / rows.length) * rows.length);
        return (
          <g key={row.key}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
              {copy.summaryRow[row.key]}
            </Label>
            <rect
              x={X0}
              y={y + 7}
              width={Math.max(1.5, (row.ratio / max) * 260 * t)}
              height={10}
              fill={SLOW_COLOR}
            />
            {t >= 1 ? (
              <Label x={X1} y={y + 16} anchor="end" size={9} mono weight={700} tone="block">
                {copy.times(row.ratio.toFixed(2))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function LeakyScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  switch (scene) {
    case "stream":
      return <StreamScene copy={copy} progress={progress} />;
    case "loss":
      return <LossScene copy={copy} progress={progress} />;
    case "array":
      return <ArrayScene copy={copy} progress={progress} />;
    case "sql":
      return <SqlScene copy={copy} progress={progress} />;
    case "summary":
      return <SummaryScene copy={copy} progress={progress} />;
  }
}
