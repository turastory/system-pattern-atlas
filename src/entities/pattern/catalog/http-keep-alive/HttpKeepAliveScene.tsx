import { COPY } from "@/entities/pattern/catalog/http-keep-alive/copy";
import {
  connections,
  count,
  laterMedian,
  median,
  progressAt,
  SCENE_TIMING,
  SCENES,
  type CellsScene,
  type ClientRequest,
  type Outcome,
  type SceneId,
  type TimelineScene,
} from "@/entities/pattern/catalog/http-keep-alive/simulation";
import {
  latencyHeight,
  outcomeColor,
  timeX,
} from "@/entities/pattern/catalog/http-keep-alive/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, PAPER, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const LEGEND_Y = 214;
const FOOT_Y = 228;

/** Rough width of a size-9 label: Hangul about 9 units a character, Latin about 5. */
function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x3000 ? 9 : 5), 0);
}

function Legend({
  outcomes,
  copy,
}: {
  readonly outcomes: readonly Outcome[];
  readonly copy: Copy;
}) {
  const starts = outcomes.map((_, index) =>
    outcomes
      .slice(0, index)
      .reduce((sum, outcome) => sum + 22 + textWidth(copy.legend[outcome]), 8),
  );
  return (
    <g>
      {outcomes.map((outcome, index) => (
        <g key={outcome}>
          <rect
            x={starts[index]}
            y={LEGEND_Y - 4}
            width={8}
            height={8}
            fill={outcomeColor(outcome)}
          />
          <Label x={starts[index]! + 11} y={LEGEND_Y} anchor="start" size={9}>
            {copy.legend[outcome]}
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

/* ---------- Timeline: latency bars over time, the backend's accepts below ---------- */

const X0 = 44;
const X1 = 344;
const ROW_TOP = [20, 108] as const;
const CHART_H = 46;
const AXIS_Y = 194;

function timelineOutcome(id: SceneId, scene: TimelineScene, copy: Copy) {
  const [top, bottom] = scene.rows;
  if (id === "new")
    return {
      text: copy.outcome.median(
        Math.round(median(top!.requests.map((r) => r.took))),
        Math.round(median(bottom!.requests.map((r) => r.took))),
      ),
      tone: "block" as Tone,
    };
  if (id === "reuse")
    return {
      text: copy.outcome.median(laterMedian(top!.run), laterMedian(bottom!.run)),
      tone: "probe" as Tone,
    };
  return {
    text: copy.outcome.accepts(top!.accepts.length, bottom!.accepts.length),
    tone: "probe" as Tone,
  };
}

function TimelineView({
  id,
  scene,
  copy,
  progress,
}: {
  readonly id: SceneId;
  readonly scene: TimelineScene;
  readonly copy: Copy;
  readonly progress: number;
}) {
  const now = progress * scene.endMs;
  const ended = progress >= 1;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const isPool = id === "pool";
  return (
    <>
      {scene.rows.map((row, index) => {
        const top = ROW_TOP[index]!;
        const base = top + 18 + CHART_H;
        const laneY = base + 12;
        const y = (ms: number) => base - latencyHeight(ms, scene.maxMs, CHART_H);
        const accepted = row.accepts.filter((at) => at <= now).length;
        const done = row.requests.filter((r) => r.sent + r.took <= now).length;
        return (
          <g key={row.run}>
            <Label x={8} y={top + 6} anchor="start" size={9.5} mono>
              {copy.rows[row.label]}
            </Label>
            <Label x={X1} y={top + 6} anchor="end" size={9.5} mono weight={650} tone="on">
              {copy.backendCount(accepted)}
            </Label>
            {isPool ? (
              <Label x={X0} y={top + 22} anchor="start" size={9} mono>
                {copy.requestCount(done, row.requests.length)}
              </Label>
            ) : (
              <>
                <line x1={X0} x2={X1} y1={y(100)} y2={y(100)} stroke={GRID} strokeWidth={0.8} />
                <Label x={X0 - 4} y={y(100)} anchor="end" size={8.5} mono>
                  {copy.ms(100)}
                </Label>
                <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={1} />
                {row.requests.map((request, i) => {
                  if (request.sent > now) return null;
                  const waited = Math.min(request.took, now - request.sent);
                  const isAnswered = waited >= request.took;
                  return (
                    <line
                      key={i}
                      x1={x(request.sent) + 1.5}
                      x2={x(request.sent) + 1.5}
                      y1={base}
                      y2={y(waited)}
                      stroke={isAnswered ? outcomeColor(request.outcome) : FAINT}
                      strokeWidth={3}
                    />
                  );
                })}
              </>
            )}
            <line x1={X0} x2={X1} y1={laneY} y2={laneY} stroke={WIRE} strokeWidth={1} />
            {row.accepts.map((at, i) =>
              at <= now ? (
                <line
                  key={i}
                  x1={x(at)}
                  x2={x(at)}
                  y1={laneY - (isPool ? 14 : 5)}
                  y2={laneY + 5}
                  stroke={INK}
                  strokeWidth={isPool ? 0.8 : 1.2}
                />
              ) : null,
            )}
            <Label x={X0 - 4} y={laneY} anchor="end" size={8.5}>
              {copy.lane}
            </Label>
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={1} />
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
      <Label x={X0} y={AXIS_Y + 8} size={9} mono>
        0
      </Label>
      <Label x={X1} y={AXIS_Y + 8} anchor="end" size={9} mono>
        {copy.seconds(String(scene.endMs / 1000))}
      </Label>
      <Legend outcomes={isPool ? [] : ["opened", "reused"]} copy={copy} />
      {ended ? <Outcome {...timelineOutcome(id, scene, copy)} /> : null}
    </>
  );
}

/* ---------- Cells: one cell per request ---------- */

const CELL_X0 = 30;
const PITCH = 7;

function cellX(index: number): number {
  return CELL_X0 + index * PITCH;
}

function rowCounter(requests: readonly ClientRequest[], label: string, copy: Copy): string {
  if (label === "get") return `${copy.legend.resent} ${count(requests, "resent")}`;
  if (label === "short") return `${copy.legend.opened} ${count(requests, "opened")}`;
  return `${copy.legend.failed} ${count(requests, "failed")}`;
}

function RaceView({
  id,
  scene,
  copy,
  progress,
}: {
  readonly id: SceneId;
  readonly scene: CellsScene;
  readonly copy: Copy;
  readonly progress: number;
}) {
  // Cell 0 is the first request (no idle); cell i > 0 sat idle 900 + 5 (i - 1) ms.
  const markX = cellX(21) + 3;
  const tops = [42, 116] as const;
  return (
    <>
      <line x1={markX} x2={markX} y1={34} y2={186} stroke={WIRE} strokeDasharray="3 3" />
      <Label x={markX} y={26} size={9} mono>
        {`${copy.serverTimeout} 1s`}
      </Label>
      {scene.rows.map((row, index) => {
        const top = tops[index]!;
        const shown = Math.floor(progress * row.requests.length + 1e-9);
        return (
          <g key={row.label}>
            <Label x={8} y={top} anchor="start" size={9.5} mono>
              {copy.rows[row.label]}
            </Label>
            <Label x={344} y={top} anchor="end" size={9.5} mono weight={650} tone="on">
              {rowCounter(row.requests.slice(0, shown), row.label, copy)}
            </Label>
            {row.requests.map((request, i) => (
              <rect
                key={i}
                x={cellX(i)}
                y={top + 9}
                width={PITCH - 1}
                height={16}
                rx={1}
                fill={i < shown ? outcomeColor(request.outcome) : PAPER}
                stroke={i < shown ? "none" : GRID}
              />
            ))}
            <Label x={cellX(1) - 4} y={top + 34} anchor="end" size={8.5}>
              {copy.idle}
            </Label>
            <Label x={cellX(1)} y={top + 34} anchor="start" size={8.5} mono>
              {copy.ms(900)}
            </Label>
            <Label x={cellX(41) + PITCH - 1} y={top + 34} anchor="end" size={8.5} mono>
              {copy.ms(1100)}
            </Label>
          </g>
        );
      })}
      <Legend outcomes={["reused", "opened", "resent", "failed"]} copy={copy} />
      {progress >= 1 ? (
        id === "race" ? (
          <Outcome
            text={copy.outcome.failed(count(scene.rows[0]!.requests, "failed"))}
            tone="fail"
          />
        ) : (
          <Outcome
            text={copy.outcome.fixed(count(scene.rows[1]!.requests, "failed"))}
            tone="probe"
          />
        )
      ) : null}
    </>
  );
}

function CapView({
  scene,
  copy,
  progress,
}: {
  readonly scene: CellsScene;
  readonly copy: Copy;
  readonly progress: number;
}) {
  const requests = scene.rows[0]!.requests;
  const order = [...new Set(requests.map((request) => request.conn))];
  const shown = Math.floor(progress * requests.length + 1e-9);
  const cap = 50;
  return (
    <>
      {order.map((conn, row) => {
        const y = 34 + row * 38;
        const own = requests
          .map((request, index) => ({ request, index }))
          .filter(({ request }) => request.conn === conn);
        return (
          <g key={conn}>
            <Label x={8} y={y + 8} anchor="start" size={9.5} mono>
              {copy.connection(row + 1)}
            </Label>
            {own.map(({ request, index }, i) => (
              <rect
                key={index}
                x={46 + (i % cap) * 6}
                y={y}
                width={5}
                height={16}
                rx={0.8}
                fill={index < shown ? outcomeColor(request.outcome) : PAPER}
                stroke={index < shown ? "none" : GRID}
              />
            ))}
          </g>
        );
      })}
      <Legend outcomes={["opened", "reused"]} copy={copy} />
      {progress >= 1 ? <Outcome text={copy.outcome.cap(connections(requests))} tone="on" /> : null}
    </>
  );
}

/** One chapter's scene: a recorded run, as latency bars over time or as one cell per request. */
export function HttpKeepAliveScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = progressAt(elapsed);
  const scene = SCENES[id];
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      {scene.kind === "timeline" ? (
        <TimelineView id={id} scene={scene} copy={copy} progress={progress} />
      ) : id === "cap" ? (
        <CapView scene={scene} copy={copy} progress={progress} />
      ) : (
        <RaceView id={id} scene={scene} copy={copy} progress={progress} />
      )}
    </Diagram>
  );
}
