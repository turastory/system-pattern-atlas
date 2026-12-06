import { COPY } from "@/entities/pattern/catalog/percentiles/copy";
import { percent, RUN, type MergeCase } from "@/entities/pattern/catalog/percentiles/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const HOLD_MS = 3000;

export type RunSceneId = "merge" | "samples" | "fanout";

/** The recorded local runs (verifiedRun.ts), one chart per chapter, revealed step by step. */
export function RunScene({ scene }: { readonly scene: RunSceneId }) {
  if (scene === "merge") return <MergeScene />;
  if (scene === "samples") return <SamplesScene />;
  return <FanOutScene />;
}

const ms = (value: number) => Math.round(value * 10) / 10;
const grow = (time: number, from: number, length: number) =>
  Math.min(1, Math.max(0, (time - from) / length));

/* ---------- merging four instances ---------- */

const MERGE = { top: 52, base: 156, maxMs: 900, barW: 22, gap: 12 } as const;
const MERGE_PLAY_MS = 3200;

function MergePanel({
  x,
  title,
  data,
  time,
}: {
  readonly x: number;
  readonly title: string;
  readonly data: MergeCase;
  readonly time: number;
}) {
  const copy = COPY[useLocale()].merge;
  const h = MERGE.base - MERGE.top;
  const y = (value: number) => MERGE.base - (Math.min(value, MERGE.maxMs) / MERGE.maxMs) * h;
  const width = 4 * MERGE.barW + 3 * MERGE.gap;
  const bars = grow(time, 0, 1200);
  const isAverageShown = time >= 1600;
  const isMergedShown = time >= 2600;
  return (
    <g>
      <Label x={x + width / 2} y={38} size={10} weight={700} tone="on">
        {title}
      </Label>
      <path d={`M${x - 6} ${MERGE.base + 0.5}H${x + width + 6}`} stroke={GRID} />
      {data.instances.map((instance, index) => {
        const bx = x + index * (MERGE.barW + MERGE.gap);
        const top = MERGE.base - (MERGE.base - y(instance.p99Ms)) * bars;
        return (
          <g key={index}>
            <rect
              x={bx}
              y={top}
              width={MERGE.barW}
              height={Math.max(1, MERGE.base - top)}
              rx={1.5}
              fill={instance.isStalled ? STATE.block.strong : INK}
            />
            <Label x={bx + MERGE.barW / 2} y={MERGE.base + 11} size={9} mono tone="on">
              {`${instance.share}%`}
            </Label>
          </g>
        );
      })}
      {isAverageShown ? (
        <>
          <path
            d={`M${x - 6} ${y(data.avgOfP99Ms)}H${x + width + 6}`}
            stroke={INK}
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
          <Label x={x + width / 2} y={MERGE.base + 30} size={9.5} mono tone="on">
            {copy.average(data.avgOfP99Ms)}
          </Label>
        </>
      ) : null}
      {isMergedShown ? (
        <>
          <path
            d={`M${x - 6} ${y(data.mergedP99Ms)}H${x + width + 6}`}
            stroke={STATE.probe.strong}
            strokeWidth={1.6}
          />
          <Label x={x + width / 2} y={MERGE.base + 45} size={9.5} mono weight={700} tone="probe">
            {copy.merged(data.mergedP99Ms)}
          </Label>
        </>
      ) : null}
    </g>
  );
}

function MergeScene() {
  const copy = COPY[useLocale()].merge;
  const time = useLoopTime(MERGE_PLAY_MS + HOLD_MS, MERGE_PLAY_MS);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      <MergePanel x={22} title={copy.busy} data={RUN.merge.busy} time={time} />
      <MergePanel x={198} title={copy.quiet} data={RUN.merge.quiet} time={time} />
      {time >= MERGE_PLAY_MS ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- sample counts ---------- */

const SAMPLES = { x: 92, w: 200, maxMs: 65, firstY: 70, rowGap: 42 } as const;
const ROW_MS = 700;

function SamplesScene() {
  const locale = useLocale();
  const copy = COPY[locale].samples;
  const rows = RUN.samples.windows.filter((row) => row.q === 0.99);
  const play = ROW_MS * rows.length;
  const time = useLoopTime(play + HOLD_MS, play);
  const x = (value: number) =>
    SAMPLES.x + (Math.min(value, SAMPLES.maxMs) / SAMPLES.maxMs) * SAMPLES.w;
  const allX = x(RUN.samples.all.p99Ms);
  const lastY = SAMPLES.firstY + (rows.length - 1) * SAMPLES.rowGap;
  const atMax = RUN.samples.windows.find((row) => row.size === 100 && row.q === 0.999);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      <path
        d={`M${allX} ${SAMPLES.firstY - 22}V${lastY + 14}`}
        stroke={STATE.probe.strong}
        strokeWidth={1}
        strokeDasharray="3 2"
      />
      <Label x={allX} y={SAMPLES.firstY - 28} size={9} mono tone="probe">
        {copy.all(RUN.samples.all.p99Ms)}
      </Label>
      {rows.map((row, index) => {
        const y = SAMPLES.firstY + index * SAMPLES.rowGap;
        const shown = grow(time, index * ROW_MS, ROW_MS * 0.8);
        const from = x(row.minMs);
        const to = from + (x(row.maxMs) - from) * shown;
        return (
          <g key={row.size}>
            <Label x={8} y={y} anchor="start" size={10} weight={700} tone="on">
              {copy.size(row.size.toLocaleString(locale === "ko" ? "ko-KR" : "en-US"))}
            </Label>
            <path d={`M${SAMPLES.x} ${y}H${SAMPLES.x + SAMPLES.w}`} stroke={GRID} />
            {shown > 0 ? (
              <>
                <rect
                  x={from}
                  y={y - 4}
                  width={Math.max(1.5, to - from)}
                  height={8}
                  rx={2}
                  fill={INK}
                />
                {shown >= 1 ? (
                  <>
                    <rect
                      x={x(row.medianMs) - 1}
                      y={y - 8}
                      width={2}
                      height={16}
                      fill={STATE.block.strong}
                    />
                    <Label
                      x={SAMPLES.x + SAMPLES.w + 6}
                      y={y}
                      anchor="start"
                      size={9}
                      mono
                      tone="on"
                    >
                      {`${ms(row.minMs)}~${ms(row.maxMs)}`}
                    </Label>
                  </>
                ) : null}
              </>
            ) : null}
            {index === 0 && shown >= 1 && atMax ? (
              <Label x={allX + 5} y={y + 16} anchor="start" size={9} mono tone="block">
                {copy.atMax}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={SAMPLES.x} y={lastY + 26} anchor="start" size={9} mono>
        0
      </Label>
      <Label x={SAMPLES.x + SAMPLES.w} y={lastY + 26} anchor="end" size={9} mono>
        {`${SAMPLES.maxMs}ms`}
      </Label>
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- fan-out ---------- */

const BAR = { x: 52, w: 150, h: 14 } as const;
const FIRST_Y = 64;
const ROW_GAP = 30;
const GROW_MS = 600;

function FanOutScene() {
  const copy = COPY[useLocale()].fanout;
  const play = GROW_MS * RUN.fanout.length;
  const time = useLoopTime(play + HOLD_MS, play);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      <Label x={8} y={30} anchor="start" size={9.5} mono tone="on">
        {copy.header(RUN.backend.p99Ms)}
      </Label>
      <Label x={BAR.x} y={46} anchor="start" size={9}>
        {copy.share}
      </Label>
      <Label x={WIDTH - 8} y={46} anchor="end" size={9}>
        {copy.p50}
      </Label>
      {RUN.fanout.map((row, index) => {
        const grown = grow(time, index * GROW_MS, GROW_MS);
        const y = FIRST_Y + index * ROW_GAP;
        const isSlowMedian = row.p50Ms > RUN.backend.p99Ms;
        return (
          <g key={row.n}>
            <Label x={8} y={y} anchor="start" size={10} weight={700} mono tone="on">
              {`n=${row.n}`}
            </Label>
            <rect x={BAR.x} y={y - BAR.h / 2} width={BAR.w} height={BAR.h} rx={2} fill={GRID} />
            <rect
              x={BAR.x}
              y={y - BAR.h / 2}
              width={BAR.w * row.overShare * grown}
              height={BAR.h}
              rx={2}
              fill={isSlowMedian ? STATE.block.strong : INK}
            />
            <rect
              x={BAR.x + BAR.w * row.formula - 0.8}
              y={y - BAR.h / 2 - 3}
              width={1.6}
              height={BAR.h + 6}
              fill={INK}
            />
            {grown >= 1 ? (
              <>
                <Label x={BAR.x + BAR.w + 6} y={y} anchor="start" size={9.5} mono tone="on">
                  {`${percent(row.overShare)}%`}
                </Label>
                <Label
                  x={WIDTH - 8}
                  y={y}
                  anchor="end"
                  size={9.5}
                  mono
                  weight={isSlowMedian ? 700 : 400}
                  tone={isSlowMedian ? "block" : "on"}
                >
                  {`${ms(row.p50Ms)}ms`}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
