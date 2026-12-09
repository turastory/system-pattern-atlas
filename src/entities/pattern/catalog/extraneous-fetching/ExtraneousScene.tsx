import { COPY } from "@/entities/pattern/catalog/extraneous-fetching/copy";
import { RECORDED, ratios } from "@/entities/pattern/catalog/extraneous-fetching/recordedRuns";
import {
  gridState,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/extraneous-fetching/simulation";
import {
  EMPTY_COLOR,
  EXTRA_COLOR,
  grouped,
  ratioText,
  shortPlan,
  USED_COLOR,
} from "@/entities/pattern/catalog/extraneous-fetching/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_W = 336;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

const COLS = 25;
const CELL = 11;
const CELLS = 100;
const GRID_X = (WIDTH - COLS * CELL) / 2;

/**
 * Chapters 1 and 2: 100 cells fill with what the database returned, then every cell the answer
 * does not use fades. `kept` cells stay (one category), or none when the rows are summed away.
 */
function GridScene({
  copy,
  progress,
  header,
  rowsPerCell,
  kept,
  way,
}: {
  copy: Copy;
  progress: number;
  header: string;
  rowsPerCell: number;
  kept: number;
  way: {
    readonly rows: number;
    readonly bytes: number;
    readonly jsonBytes: number;
    readonly medianMs: number;
  };
}) {
  const { filled } = gridState(CELLS, progress / 0.6, kept);
  const fade = clamp((progress - 0.6) / 0.2);
  const top = 40;
  const bottom = top + (CELLS / COLS) * CELL;
  const isDone = progress >= 0.85;
  return (
    <Diagram width={WIDTH} height={bottom + 62} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {header}
      </Label>
      <Label x={X0} y={30} anchor="start" size={9} mono>
        {copy.cell(grouped(rowsPerCell))}
      </Label>
      {Array.from({ length: CELLS }, (_, i) => {
        const isKept = i >= 42 && i < 42 + kept;
        const isFilled = i < filled;
        return (
          <rect
            key={i}
            x={GRID_X + (i % COLS) * CELL}
            y={top + Math.floor(i / COLS) * CELL}
            width={CELL - 2}
            height={CELL - 2}
            fill={isFilled ? (isKept && fade > 0 ? USED_COLOR : EXTRA_COLOR) : "none"}
            stroke={isFilled ? "none" : EMPTY_COLOR}
            strokeWidth={0.6}
            opacity={isFilled && !isKept ? 1 - 0.8 * fade : 1}
          />
        );
      })}
      {isDone ? (
        <>
          <Label x={X0} y={bottom + 18} anchor="start" size={9.5} mono weight={700} tone="block">
            {copy.returned(grouped(way.rows), grouped(way.bytes))}
          </Label>
          <Label x={X0} y={bottom + 34} anchor="start" size={9.5} mono weight={700} tone="on">
            {copy.response(grouped(way.jsonBytes))}
          </Label>
          <Label x={X1} y={bottom + 34} anchor="end" size={9.5} mono weight={700} tone="block">
            {copy.ms(String(way.medianMs))}
          </Label>
        </>
      ) : null}
    </Diagram>
  );
}

/** A labelled row: name at the left, value at the right on the same line, a bar below. */
function BarRow({
  y,
  label,
  value,
  share,
  color,
  tone,
  isShown,
}: {
  y: number;
  label: string;
  value: string;
  share: number;
  color: string;
  tone: "on" | "block";
  isShown: boolean;
}) {
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      <rect
        x={X0}
        y={y + 8}
        width={BAR_W}
        height={9}
        fill="none"
        stroke={EMPTY_COLOR}
        strokeWidth={0.6}
      />
      <rect x={X0} y={y + 8} width={Math.max(1.5, BAR_W * share)} height={9} fill={color} />
      {isShown ? (
        <Label x={X1} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
          {value}
        </Label>
      ) : null}
    </g>
  );
}

/** Chapter 3: bytes the database returned for the same answers, fetched whole or asked for. */
function FixScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { names, total } = RECORDED;
  const rows = [
    { label: copy.fixRow.namesOnClient, way: names.onClient, isExtra: true },
    { label: copy.fixRow.namesInDb, way: names.inCategory, isExtra: false },
    { label: copy.fixRow.totalOnClient, way: total.onClient, isExtra: true },
    { label: copy.fixRow.totalInDb, way: total.inDatabase, isExtra: false },
  ];
  const max = names.onClient.bytes;
  return (
    <Diagram width={WIDTH} height={30 + rows.length * 32} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.fix}
      </Label>
      {rows.map((row, index) => {
        const t = clamp((progress * 1.25 - index / rows.length) * rows.length);
        return (
          <BarRow
            key={row.label}
            y={34 + index * 32}
            label={row.label}
            value={copy.bytesMs(grouped(row.way.bytes), String(row.way.medianMs))}
            share={(row.way.bytes / max) * t}
            color={row.isExtra ? EXTRA_COLOR : USED_COLOR}
            tone={row.isExtra ? "block" : "on"}
            isShown={t >= 1}
          />
        );
      })}
    </Diagram>
  );
}

/** Chapter 4: every column of the category's rows against id and name from the index alone. */
function CoveringScene({ copy, progress }: { copy: Copy; progress: number }) {
  const { allColumns, inCategory } = RECORDED.names;
  const rows = [
    { label: copy.coveringRow.all, way: allColumns, color: EXTRA_COLOR, tone: "block" as const },
    { label: copy.coveringRow.needed, way: inCategory, color: USED_COLOR, tone: "on" as const },
  ];
  const max = allColumns.medianMs;
  return (
    <Diagram width={WIDTH} height={146} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.covering}
      </Label>
      {rows.map((row, index) => {
        const y = 36 + index * 54;
        const t = clamp((progress * 1.2 - index * 0.4) / 0.4);
        return (
          <g key={row.label}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono weight={700} tone="on">
              {row.label}
            </Label>
            <Label x={X0} y={y + 14} anchor="start" size={9} mono>
              {shortPlan(row.way.plan)}
            </Label>
            <rect
              x={X0}
              y={y + 21}
              width={Math.max(1.5, (row.way.medianMs / max) * 190 * t)}
              height={10}
              fill={row.color}
            />
            {t >= 1 ? (
              <Label x={X1} y={y + 30} anchor="end" size={9} mono weight={700} tone={row.tone}>
                {copy.bytesMs(grouped(row.way.bytes), String(row.way.medianMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 5: each extraneous way over its fix, in bytes and in time (bar). */
function SummaryScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = ratios();
  const max = Math.max(...rows.map((row) => row.time));
  return (
    <Diagram width={WIDTH} height={30 + rows.length * 32} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.summary}
      </Label>
      {rows.map((row, index) => {
        const t = clamp((progress * 1.25 - index / rows.length) * rows.length);
        return (
          <BarRow
            key={row.key}
            y={34 + index * 32}
            label={copy.summaryRow[row.key]}
            value={copy.ratio(ratioText(row.bytes), ratioText(row.time))}
            share={(row.time / max) * t}
            color={EXTRA_COLOR}
            tone="block"
            isShown={t >= 1}
          />
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function ExtraneousScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  switch (scene) {
    case "filter":
      return (
        <GridScene
          copy={copy}
          progress={progress}
          header={copy.header.filter}
          rowsPerCell={RECORDED.names.onClient.rows / 100}
          kept={1}
          way={RECORDED.names.onClient}
        />
      );
    case "aggregate":
      return (
        <GridScene
          copy={copy}
          progress={progress}
          header={copy.header.aggregate}
          rowsPerCell={RECORDED.total.onClient.rows / 100}
          kept={0}
          way={RECORDED.total.onClient}
        />
      );
    case "fix":
      return <FixScene copy={copy} progress={progress} />;
    case "covering":
      return <CoveringScene copy={copy} progress={progress} />;
    case "summary":
      return <SummaryScene copy={copy} progress={progress} />;
  }
}
