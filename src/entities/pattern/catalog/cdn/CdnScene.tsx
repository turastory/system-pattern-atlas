import { COPY } from "@/entities/pattern/catalog/cdn/copy";
import {
  GRIDS,
  median,
  progressAt,
  rowOrigin,
  SCENE_TIMING,
  TIMELINES,
  type Answer,
  type GridRow,
  type GridRun,
  type SceneId,
  type TimelineRun,
} from "@/entities/pattern/catalog/cdn/simulation";
import { answerColor, cellXY, timeX, ttfbHeight } from "@/entities/pattern/catalog/cdn/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const LEGEND_Y = 212;
const FOOT_Y = 228;

/** Rough width of a size-9 label: Hangul about 9 units a character, Latin about 5. */
function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x3000 ? 9 : 5), 0);
}

function Legend({ answers, copy }: { readonly answers: readonly Answer[]; readonly copy: Copy }) {
  const starts = answers.map((_, index) =>
    answers.slice(0, index).reduce((sum, answer) => sum + 24 + textWidth(copy.legend[answer]), 8),
  );
  return (
    <g>
      {answers.map((answer, index) => (
        <g key={answer}>
          <rect
            x={starts[index]}
            y={LEGEND_Y - 4}
            width={8}
            height={8}
            fill={answerColor(answer)}
          />
          <Label x={starts[index]! + 11} y={LEGEND_Y} anchor="start" size={9}>
            {copy.legend[answer]}
          </Label>
        </g>
      ))}
    </g>
  );
}

function Outcome({ text, tone }: { readonly text: string; readonly tone: Tone }) {
  return (
    <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Timeline: TTFB bars over time above the origin's request log ---------- */

const X0 = 58;
const X1 = 340;
const BASE_Y = 128;
const CHART_H = 84;
const LANE_Y = 156;
const AXIS_Y = 182;

function TimelineScene({
  scene,
  copy,
  progress,
}: {
  readonly scene: TimelineRun;
  readonly copy: Copy;
  readonly progress: number;
}) {
  const now = progress * scene.endMs;
  const ended = progress >= 1;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const y = (ms: number) => BASE_Y - ttfbHeight(ms, CHART_H);
  const originNow = scene.origin.filter((request) => request.at <= now).length;
  const answers: readonly Answer[] = scene.id === "direct" ? ["miss"] : ["hit", "miss"];
  return (
    <>
      <Label x={X1} y={28} anchor="end" size={10} mono weight={650} tone="on">
        {copy.originCount(originNow)}
      </Label>
      {[100, 200].map((ms) => (
        <g key={ms}>
          <line x1={X0} x2={X1} y1={y(ms)} y2={y(ms)} stroke={GRID} strokeWidth={0.8} />
          <Label x={X0 - 6} y={y(ms)} anchor="end" size={9} mono>
            {copy.ms(ms)}
          </Label>
        </g>
      ))}
      <Label x={X0 - 6} y={BASE_Y - CHART_H - 8} anchor="end" size={9}>
        {copy.ttfb}
      </Label>
      <line x1={X0} x2={X1} y1={BASE_Y} y2={BASE_Y} stroke={WIRE} strokeWidth={1} />
      {scene.requests.map((request, index) => {
        if (request.sent > now) return null;
        const waited = Math.min(request.ttfb, now - request.sent);
        const isAnswered = waited >= request.ttfb;
        return (
          <line
            key={index}
            x1={x(request.sent)}
            x2={x(request.sent)}
            y1={BASE_Y}
            y2={y(waited)}
            stroke={isAnswered ? answerColor(request.answer) : FAINT}
            strokeWidth={3}
          />
        );
      })}
      <TxLane
        x={8}
        y={LANE_Y}
        w={X1 - 8}
        label={copy.lane}
        role="store"
        chipWidth={44}
        fontSize={10}
      />
      {scene.origin.map((request, index) =>
        request.at <= now ? (
          <line
            key={index}
            x1={x(request.at)}
            x2={x(request.at)}
            y1={LANE_Y - 6}
            y2={LANE_Y + 6}
            stroke="#1d1f23"
            strokeWidth={1.2}
          />
        ) : null,
      )}
      {!ended ? (
        <line
          x1={x(now)}
          x2={x(now)}
          y1={AXIS_Y - 6}
          y2={AXIS_Y}
          stroke={FAINT}
          strokeWidth={1.6}
        />
      ) : null}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
      <Label x={X0} y={AXIS_Y + 10} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 10} anchor="end" size={9} mono>
        {copy.seconds(String(scene.endMs / 1000))}
      </Label>
      <Legend answers={answers} copy={copy} />
      {ended ? (
        <Outcome
          text={copy.outcome.ttfb(Math.round(median(scene.requests.map((r) => r.ttfb))))}
          tone={scene.id === "direct" ? "fail" : "probe"}
        />
      ) : null}
    </>
  );
}

/* ---------- Grid: one cell per request ---------- */

interface RowLayout {
  /** Label position and anchor. */
  readonly label: { readonly x: number; readonly y: number };
  /** Counter position (anchor end) or none. */
  readonly counter?: { readonly x: number; readonly y: number; readonly anchor: "start" | "end" };
  readonly x0: number;
  readonly y0: number;
  readonly cols: number;
  readonly pitch: number;
  readonly cell: number;
  /** Draw each empty cell (few cells) or one backdrop (many). */
  readonly isSparse: boolean;
}

function layoutOf(id: GridRun["id"], index: number): RowLayout {
  if (id === "zipf" || id === "shield") {
    const x0 = index === 0 ? 22 : 190;
    return {
      label: { x: x0, y: 34 },
      counter: { x: x0, y: 196, anchor: "start" },
      x0,
      y0: 44,
      cols: 20,
      pitch: 7,
      cell: 6,
      isSparse: false,
    };
  }
  if (id === "headers") {
    const y0 = 34 + index * 30;
    return {
      label: { x: 8, y: y0 + 8 },
      counter: { x: 344, y: y0 + 8, anchor: "end" },
      x0: 160,
      y0,
      cols: 6,
      pitch: 20,
      cell: 16,
      isSparse: true,
    };
  }
  if (id === "key") {
    const y0 = 44 + index * 52;
    return {
      label: { x: 11, y: y0 - 10 },
      counter: { x: 341, y: y0 - 10, anchor: "end" },
      x0: 11,
      y0,
      cols: 30,
      pitch: 11,
      cell: 9,
      isSparse: true,
    };
  }
  const y0 = 50 + index * 30;
  return {
    label: { x: 8, y: y0 + 8.5 },
    x0: 118,
    y0,
    cols: 11,
    pitch: 20,
    cell: 17,
    isSparse: true,
  };
}

function rowCounter(id: GridRun["id"], row: GridRow, progress: number, copy: Copy): string {
  const origin = copy.originCount(rowOrigin(row, progress));
  if ((id === "zipf" || id === "shield") && progress >= 1) {
    const hits = row.cells.filter((cell) => cell.answer === "hit").length;
    return `${copy.hits(Math.round((hits / row.cells.length) * 100))}, ${origin}`;
  }
  return origin;
}

function gridOutcome(scene: GridRun, copy: Copy): { readonly text: string; readonly tone: Tone } {
  const origin = scene.rows.map((row) => rowOrigin(row));
  if (scene.id === "zipf")
    return { text: copy.outcome.fewer(origin[0]!, origin[1]!), tone: "fail" };
  if (scene.id === "shield")
    return { text: copy.outcome.fewer(origin[0]!, origin[1]!), tone: "probe" };
  if (scene.id === "key")
    return { text: copy.outcome.fewer(origin[0]!, origin[2]!), tone: "probe" };
  if (scene.id === "purge") {
    const old = scene.rows.flatMap((row) => row.cells).filter((cell) => cell.answer === "old");
    return { text: copy.outcome.old(old.length), tone: "fail" };
  }
  return { text: copy.outcome.origin(origin.reduce((a, b) => a + b, 0)), tone: "on" };
}

const GRID_ANSWERS: Record<GridRun["id"], readonly Answer[]> = {
  zipf: ["hit", "miss"],
  headers: ["hit", "miss"],
  key: ["hit", "miss"],
  purge: ["hit", "miss", "old"],
  shield: ["hit", "shield", "miss"],
};

function GridScene({
  scene,
  copy,
  progress,
}: {
  readonly scene: GridRun;
  readonly copy: Copy;
  readonly progress: number;
}) {
  const isPurge = scene.id === "purge";
  const marker = (slot: number) => layoutOf("purge", 0).x0 + slot * 20 - 2;
  return (
    <>
      {isPurge ? (
        <g>
          <line
            x1={marker(1)}
            x2={marker(1)}
            y1={42}
            y2={50 + 3 * 30 + 21}
            stroke={WIRE}
            strokeDasharray="3 3"
          />
          <Label x={marker(1)} y={34} size={9}>
            {copy.deploy}
          </Label>
          <Label x={marker(4) + 10.5} y={34} size={9}>
            {copy.purge}
          </Label>
        </g>
      ) : null}
      {scene.rows.map((row, index) => {
        const layout = layoutOf(scene.id, index);
        const rows = Math.ceil(row.cells.length / layout.cols);
        return (
          <g key={row.label}>
            <Label
              x={layout.label.x}
              y={layout.label.y}
              anchor="start"
              size={9.5}
              mono={scene.id !== "zipf" && scene.id !== "shield"}
            >
              {copy.rows[row.label]}
            </Label>
            {layout.counter ? (
              <Label
                x={layout.counter.x}
                y={layout.counter.y}
                anchor={layout.counter.anchor}
                size={9.5}
                mono
                weight={650}
                tone="on"
              >
                {rowCounter(scene.id, row, progress, copy)}
              </Label>
            ) : null}
            {layout.isSparse ? null : (
              <rect
                x={layout.x0 - 1}
                y={layout.y0 - 1}
                width={layout.cols * layout.pitch + 1}
                height={rows * layout.pitch + 1}
                fill={GRID}
                opacity={0.45}
              />
            )}
            {row.cells.map((cell, cellIndex) => {
              const { x, y } = cellXY(cell.slot, layout.cols, layout.pitch, layout.x0, layout.y0);
              const isShown = cell.at <= progress;
              if (!isShown && !layout.isSparse) return null;
              return (
                <g key={cellIndex}>
                  <rect
                    x={x}
                    y={y}
                    width={layout.cell}
                    height={layout.cell}
                    rx={layout.cell > 10 ? 2 : 0.6}
                    fill={isShown ? answerColor(cell.answer) : PAPER}
                    stroke={isShown ? "none" : GRID}
                  />
                  {isShown && cell.text ? (
                    <text
                      x={x + layout.cell / 2}
                      y={y + layout.cell / 2}
                      fontSize={8}
                      fontWeight={700}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={PAPER}
                      className="font-mono"
                    >
                      {cell.text}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      <Legend answers={GRID_ANSWERS[scene.id]} copy={copy} />
      {progress >= 1 ? <Outcome {...gridOutcome(scene, copy)} /> : null}
    </>
  );
}

/** One chapter's scene: a recorded run, as TTFB bars over time or as one cell per request. */
export function CdnScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = progressAt(elapsed);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      {id === "direct" || id === "edge" ? (
        <TimelineScene scene={TIMELINES[id]} copy={copy} progress={progress} />
      ) : (
        <GridScene scene={GRIDS[id]} copy={copy} progress={progress} />
      )}
    </Diagram>
  );
}
