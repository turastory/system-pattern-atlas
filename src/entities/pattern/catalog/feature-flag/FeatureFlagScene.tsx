import { COPY } from "@/entities/pattern/catalog/feature-flag/copy";
import {
  countSent,
  GRID,
  median,
  roundsShown,
  runTimeAt,
  SCENE_TIMING,
  TIMED,
  usersOnNew,
  usersWithBoth,
  type GridSceneId,
  type SceneId,
  type TimedScene,
  type TimedSceneId,
} from "@/entities/pattern/catalog/feature-flag/simulation";
import {
  formatUs,
  latencyY,
  markColor,
  markOf,
  timeX,
  type Mark,
} from "@/entities/pattern/catalog/feature-flag/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID as GRID_LINE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const X0 = 40;
const X1 = 340;
const PLOT_TOP = 56;
const PLOT_BOTTOM = 172;
const AXIS_Y = 180;
const LEGEND_Y = 208;
const FOOT_Y = 228;
const MARKS: readonly Mark[] = ["old", "new", "error"];
/** The latency axis top per scene: the remote calls need room for 15 ms and more. */
const MAX_MS: Record<TimedSceneId, number> = { release: 20, kill: 20, remote: 40, local: 20 };

function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x3000 ? 9 : 5), 0);
}

function Legend({ copy }: { readonly copy: Copy }) {
  const starts = MARKS.map((_, index) =>
    MARKS.slice(0, index).reduce((sum, mark) => sum + 24 + textWidth(copy.legend[mark]), 8),
  );
  return (
    <g>
      {MARKS.map((mark, index) => (
        <g key={mark}>
          <circle cx={starts[index]! + 4} cy={LEGEND_Y} r={3.2} fill={markColor(mark)} />
          <Label x={starts[index]! + 11} y={LEGEND_Y} anchor="start" size={9}>
            {copy.legend[mark]}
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

function counterText(scene: TimedScene, now: number, copy: Copy): string {
  const shown = scene.requests.filter((r) => r.sent + r.latency <= now);
  if (scene.id === "kill") return copy.counter.errors(shown.filter((r) => r.status >= 500).length);
  if (scene.id === "release")
    return copy.counter.newCount(shown.filter((r) => r.variant === "new").length);
  const evals = shown.filter((r) => r.sent < scene.action.at).map((r) => r.evalUs);
  return copy.counter.evalMedian(evals.length ? formatUs(median(evals)) : "-");
}

function outcome(scene: TimedScene, copy: Copy): { readonly text: string; readonly tone: Tone } {
  const { requests, action } = scene;
  const end = Infinity;
  if (scene.id === "release") {
    const after = requests.filter((r) => r.sent > action.at);
    return {
      text: copy.outcome.release(after.filter((r) => r.variant === "new").length, after.length),
      tone: "probe",
    };
  }
  if (scene.id === "kill") {
    const isError = (r: { readonly status: number }) => r.status >= 500;
    return {
      text: copy.outcome.kill(
        countSent(requests, 0, action.at, isError),
        countSent(requests, action.at, end, isError),
      ),
      tone: "fail",
    };
  }
  const before = usersOnNew(requests, 0, action.at);
  const after = usersOnNew(requests, action.at, end);
  const text = copy.outcome[scene.id](before, after);
  return { text, tone: after < before ? "fail" : "probe" };
}

function TimedRun({
  id,
  copy,
  elapsed,
}: {
  readonly id: TimedSceneId;
  readonly copy: Copy;
  readonly elapsed: number;
}) {
  const scene = TIMED[id];
  const now = runTimeAt(scene.endMs, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const maxMs = MAX_MS[id];
  const y = (ms: number) => latencyY(ms, maxMs, PLOT_TOP, PLOT_BOTTOM);
  const actionX = x(scene.action.at);
  const result = outcome(scene, copy);

  return (
    <>
      <Label x={X1} y={27} anchor="end" size={10} mono weight={650} tone="on">
        {counterText(scene, now, copy)}
      </Label>
      <line x1={X0} x2={X1} y1={y(maxMs)} y2={y(maxMs)} stroke={GRID_LINE} strokeDasharray="2 3" />
      <Label x={X0 - 5} y={y(maxMs)} anchor="end" size={9} mono>
        {`${maxMs}${copy.axis.ms}`}
      </Label>
      <Label x={X0 - 5} y={PLOT_BOTTOM} anchor="end" size={9} mono>
        0
      </Label>
      {now >= scene.action.at ? (
        <g>
          <line
            x1={actionX}
            x2={actionX}
            y1={PLOT_TOP - 6}
            y2={PLOT_BOTTOM}
            stroke={FAINT}
            strokeDasharray="3 3"
          />
          <Label x={actionX + 4} y={PLOT_TOP - 10} anchor="start" size={9} mono tone="on">
            {copy.action[id]}
          </Label>
        </g>
      ) : null}
      {scene.requests.map((request, index) => {
        if (request.sent + request.latency > now) return null;
        return (
          <circle
            key={index}
            cx={x(request.sent)}
            cy={y(request.latency)}
            r={1.9}
            fill={markColor(markOf(request))}
          />
        );
      })}
      {!ended ? (
        <line
          x1={x(now)}
          x2={x(now)}
          y1={AXIS_Y - 5}
          y2={AXIS_Y}
          stroke={FAINT}
          strokeWidth={1.6}
        />
      ) : null}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} />
      <Label x={X0} y={AXIS_Y + 10} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 10} anchor="end" size={9} mono>
        {copy.axis.end}
      </Label>
      <Legend copy={copy} />
      {ended ? <Outcome text={result.text} tone={result.tone} /> : null}
    </>
  );
}

const GRID_X0 = 58;
const GRID_X1 = 340;
const GRID_TOP = 54;
const ROW_H = 22;

function GridRun({
  id,
  copy,
  elapsed,
}: {
  readonly id: GridSceneId;
  readonly copy: Copy;
  readonly elapsed: number;
}) {
  const grid = GRID[id];
  const rows = roundsShown(elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const cell = (GRID_X1 - GRID_X0) / grid.length;
  const both = usersWithBoth(grid.map((answers) => answers.slice(0, rows)));
  const total = usersWithBoth(grid);

  return (
    <>
      <Label x={X1} y={27} anchor="end" size={10} mono weight={650} tone="on">
        {copy.counter.both(both)}
      </Label>
      <Label x={GRID_X1} y={GRID_TOP - 9} anchor="end" size={9}>
        {copy.users}
      </Label>
      {Array.from({ length: 5 }, (_, round) => (
        <g key={round}>
          <Label x={GRID_X0 - 5} y={GRID_TOP + round * ROW_H + ROW_H / 2 - 1} anchor="end" size={9}>
            {copy.request(round + 1)}
          </Label>
          {round < rows
            ? grid.map((answers, user) => (
                <rect
                  key={user}
                  x={GRID_X0 + user * cell}
                  y={GRID_TOP + round * ROW_H}
                  width={cell}
                  height={ROW_H - 3}
                  fill={answers[round] === "N" ? markColor("new") : GRID_LINE}
                />
              ))
            : null}
        </g>
      ))}
      {id === "sticky" && rows >= 3 ? (
        <g>
          <line
            x1={GRID_X0}
            x2={GRID_X1}
            y1={GRID_TOP + 2 * ROW_H - 1.5}
            y2={GRID_TOP + 2 * ROW_H - 1.5}
            stroke={FAINT}
            strokeDasharray="3 3"
          />
          <Label x={GRID_X1} y={GRID_TOP + 5 * ROW_H + 8} anchor="end" size={9} mono>
            {`${copy.restart}: ${copy.request(2)} / ${copy.request(3)}`}
          </Label>
        </g>
      ) : null}
      <g>
        <rect x={8} y={LEGEND_Y - 4} width={8} height={8} fill={GRID_LINE} />
        <Label x={19} y={LEGEND_Y} anchor="start" size={9}>
          {copy.legend.old}
        </Label>
        <rect
          x={24 + textWidth(copy.legend.old)}
          y={LEGEND_Y - 4}
          width={8}
          height={8}
          fill={markColor("new")}
        />
        <Label x={35 + textWidth(copy.legend.old)} y={LEGEND_Y} anchor="start" size={9}>
          {copy.legend.new}
        </Label>
      </g>
      {ended ? (
        <Outcome text={copy.outcome.both(total)} tone={total > 0 ? "fail" : "probe"} />
      ) : null}
    </>
  );
}

/** One chapter's scene: a timed run as dots over time, or 200 users' five answers as a grid. */
export function FeatureFlagScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {scene === "random" || scene === "sticky" ? (
        <GridRun id={scene} copy={copy} elapsed={elapsed} />
      ) : (
        <TimedRun id={scene} copy={copy} elapsed={elapsed} />
      )}
    </Diagram>
  );
}
