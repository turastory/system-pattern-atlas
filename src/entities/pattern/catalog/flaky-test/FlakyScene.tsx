import { COPY } from "@/entities/pattern/catalog/flaky-test/copy";
import {
  afterRows,
  orderRows,
  retryRows,
  runsRows,
  type RunRow,
  type SceneId,
} from "@/entities/pattern/catalog/flaky-test/simulation";
import { RECORDED } from "@/entities/pattern/catalog/flaky-test/recordedRuns";
import {
  cellAt,
  GRID_COLS,
  GRID_ROWS,
  litCount,
  spread,
} from "@/entities/pattern/catalog/flaky-test/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;
const CELL = 3;
const GAP = 0.7;
const GRID_X = 152;
const ROW_H = 30;
const TOP = 14;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function FlakyScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  switch (scene) {
    case "runs":
      return (
        <Runs
          copy={copy}
          share={share}
          rows={runsRows(copy)}
          summary={
            ended ? copy.runsSummary(RECORDED.ts.beforeDefault.failedRuns, RECORDED.runs) : ""
          }
          summaryTone="fail"
        />
      );
    case "order":
      return (
        <Runs
          copy={copy}
          share={share}
          rows={orderRows(copy)}
          summary={ended ? copy.orderSummary : ""}
          summaryTone="fail"
        />
      );
    case "retry":
      return (
        <Runs
          copy={copy}
          share={share}
          rows={retryRows(copy)}
          summary={
            ended
              ? copy.retrySummary(RECORDED.retry.retriedPassed, RECORDED.retry.retriedFailed)
              : ""
          }
          summaryTone="block"
        />
      );
    case "quarantine":
      return <Quarantine copy={copy} share={share} ended={ended} />;
    case "fixed":
      return (
        <Runs
          copy={copy}
          share={share}
          rows={afterRows(copy)}
          summary={ended ? copy.fixedSummary : ""}
          summaryTone="probe"
        />
      );
  }
}

function RowGrid({
  row,
  y,
  lit,
}: {
  readonly row: RunRow;
  readonly y: number;
  readonly lit: number;
}) {
  const failed = spread(row.failed, row.runs);
  const amber = spread(row.amber ?? 0, row.runs);
  const shown = Math.round((lit * row.runs) / 200);
  // Rows of more than 200 runs are drawn as 200 cells, each standing for runs / 200.
  const cells = Math.min(row.runs, GRID_COLS * GRID_ROWS);
  const scale = row.runs / cells;
  return (
    <g>
      {Array.from({ length: cells }, (_, index) => {
        const run = Math.floor(index * scale);
        const on = run < shown;
        const fail = [...Array(Math.ceil(scale)).keys()].some((k) => failed.has(run + k));
        const late = !fail && amber.has(run);
        const tone: Tone | undefined = !on ? undefined : fail ? "fail" : late ? "block" : "on";
        const { x, y: cy } = cellAt(index, GRID_X, y, CELL, GAP);
        return (
          <rect
            key={index}
            x={x}
            y={cy}
            width={CELL}
            height={CELL}
            fill={tone === undefined ? PAPER : tone === "on" ? FAINT : toneColor(tone)}
            stroke={tone === undefined ? GRID : "none"}
            strokeWidth={0.3}
          />
        );
      })}
    </g>
  );
}

function Runs({
  copy,
  share,
  rows,
  summary,
  summaryTone,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly rows: readonly RunRow[];
  readonly summary: string;
  readonly summaryTone: Tone;
}) {
  const lit = litCount(200, share);
  const height = TOP + 12 + rows.length * ROW_H + 24;
  const gridW = GRID_COLS * (CELL + GAP);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={GRID_X} y={TOP} anchor="start" size={9} weight={600} tone="on">
        {copy.runsOf(RECORDED.runs)}
      </Label>
      {rows.map((row, index) => {
        const y = TOP + 14 + index * ROW_H;
        const done = lit >= 200;
        return (
          <g key={row.label}>
            <Label
              x={10}
              y={y + 9}
              anchor="start"
              size={8.5}
              mono={row.mono}
              weight={600}
              tone="on"
            >
              {row.label}
            </Label>
            <RowGrid row={row} y={y} lit={lit} />
            {done ? (
              <Label
                x={GRID_X + gridW + 8}
                y={y + 9}
                anchor="start"
                size={9.5}
                mono
                weight={700}
                tone={row.failed > 0 ? "fail" : "probe"}
              >
                {copy.failed(row.failed, row.runs)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {summary ? (
        <Label
          x={WIDTH - 10}
          y={height - 12}
          anchor="end"
          size={11}
          weight={700}
          tone={summaryTone}
        >
          {summary}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Google's example: 1,000 tests, 1.5% flaky, about 15 failing; then quarantined. */
function Quarantine({
  copy,
  share,
  ended,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}) {
  const cols = 50;
  const total = 1_000;
  const size = 4;
  const gap = 1.2;
  const x0 = 46;
  const y0 = 28;
  const red = spread(15, total);
  const lit = litCount(total, share);
  const quarantined = share > 0.86;
  const height = y0 + (total / cols) * (size + gap) + 44;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={x0} y={14} anchor="start" size={9} weight={600} tone="on">
        {copy.googleTests}
      </Label>
      {Array.from({ length: total }, (_, index) => {
        const on = index < lit;
        const bad = red.has(index);
        const tone: Tone | undefined = !on
          ? undefined
          : bad
            ? quarantined
              ? "block"
              : "fail"
            : "on";
        return (
          <rect
            key={index}
            x={x0 + (index % cols) * (size + gap)}
            y={y0 + Math.floor(index / cols) * (size + gap)}
            width={size}
            height={size}
            fill={tone === undefined ? PAPER : tone === "on" ? FAINT : toneColor(tone)}
            stroke={tone === undefined ? GRID : "none"}
            strokeWidth={0.3}
          />
        );
      })}
      {lit >= total ? (
        <Label x={WIDTH - 10} y={height - 28} anchor="end" size={11} weight={700} tone="fail">
          {copy.googleSummary}
        </Label>
      ) : null}
      {ended || quarantined ? (
        <Label x={WIDTH - 10} y={height - 11} anchor="end" size={10} weight={600} tone="block">
          {copy.quarantined}
        </Label>
      ) : null}
    </Diagram>
  );
}
