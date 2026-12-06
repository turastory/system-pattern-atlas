import { COPY } from "@/entities/pattern/catalog/dark-launch/copy";
import {
  CUTOVER_AT_ITEM,
  LANES,
  median,
  MIRROR,
  runTimeAt,
  SCENE_TIMING,
  WRITES,
  type LaneSceneId,
  type SceneId,
  type UserRequest,
} from "@/entities/pattern/catalog/dark-launch/simulation";
import {
  formatMs,
  latencyY,
  markColor,
  timeX,
  type Mark,
} from "@/entities/pattern/catalog/dark-launch/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 236;
const X0 = 52;
const X1 = 340;
const USER_TOP = 44;
const USER_BOTTOM = 126;
const V2_Y = 150;
const AXIS_Y = 174;
const LEGEND_Y = 208;
const FOOT_Y = 228;
const MAX_MS = 180;

function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (char.charCodeAt(0) > 0x3000 ? 9 : 5), 0);
}

function Legend({ marks, copy }: { readonly marks: readonly Mark[]; readonly copy: Copy }) {
  const starts = marks.map((_, index) =>
    marks.slice(0, index).reduce((sum, mark) => sum + 24 + textWidth(copy.legend[mark]), 8),
  );
  return (
    <g>
      {marks.map((mark, index) => (
        <g key={mark}>
          <rect x={starts[index]} y={LEGEND_Y - 4} width={8} height={8} fill={markColor(mark)} />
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

function Axis({
  endMs,
  now,
  ended,
  copy,
}: {
  readonly endMs: number;
  readonly now: number;
  readonly ended: boolean;
  readonly copy: Copy;
}) {
  const x = (at: number) => timeX(endMs, at, X0, X1);
  return (
    <g>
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
        {`${Number((endMs / 1000).toFixed(1))}${copy.unit.s}`}
      </Label>
    </g>
  );
}

function userMark(id: LaneSceneId, request: UserRequest): Mark {
  if (!request.isV1Price) return "wrong";
  return id === "cutover" && request.item >= CUTOVER_AT_ITEM ? "v2" : "v1";
}

function LaneRun({
  id,
  copy,
  elapsed,
}: {
  readonly id: LaneSceneId;
  readonly copy: Copy;
  readonly elapsed: number;
}) {
  const scene = LANES[id];
  const now = runTimeAt(scene.endMs, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  const y = (ms: number) => latencyY(ms, MAX_MS, USER_TOP, USER_BOTTOM);
  const answered = scene.requests.filter((r) => r.sent + r.latency <= now);
  const compared = scene.comparisons.filter((c) => c.at <= now);
  const isCutover = id === "cutover";

  const counter = isCutover
    ? copy.counter.wrong(answered.filter((r) => !r.isV1Price).length)
    : copy.counter.mismatches(compared.filter((c) => !c.isMatch).length, compared.length);
  const all = scene.requests.map((r) => r.latency);
  const mismatches = scene.comparisons.filter((c) => !c.isMatch).length;
  const outcome = isCutover
    ? {
        text: copy.outcome.cutover(
          formatMs(
            median(scene.requests.filter((r) => r.item < CUTOVER_AT_ITEM).map((r) => r.latency)),
          ),
          formatMs(
            median(scene.requests.filter((r) => r.item >= CUTOVER_AT_ITEM).map((r) => r.latency)),
          ),
          scene.requests.filter((r) => !r.isV1Price).length,
        ),
        tone: "fail" as Tone,
      }
    : id === "sync"
      ? { text: copy.outcome.sync(formatMs(median(all))), tone: "fail" as Tone }
      : {
          text: copy.outcome.shadow(mismatches, scene.comparisons.length, formatMs(median(all))),
          tone: (id === "shadow" ? "probe" : "fail") as Tone,
        };

  return (
    <>
      <Label x={X1} y={27} anchor="end" size={10} mono weight={650} tone="on">
        {counter}
      </Label>
      <Label x={X0 - 6} y={(USER_TOP + USER_BOTTOM) / 2} anchor="end" size={9.5}>
        {copy.lane.users}
      </Label>
      <line x1={X0} x2={X1} y1={y(MAX_MS)} y2={y(MAX_MS)} stroke={GRID} strokeDasharray="2 3" />
      <Label x={X0 - 6} y={y(MAX_MS)} anchor="end" size={9} mono>
        {`${MAX_MS}${copy.axis.ms}`}
      </Label>
      <line x1={X0} x2={X1} y1={USER_BOTTOM} y2={USER_BOTTOM} stroke={GRID} />
      {answered.map((request, index) => {
        const mark = userMark(id, request);
        return (
          <circle
            key={index}
            cx={x(request.sent)}
            cy={y(request.latency)}
            r={mark === "wrong" ? 3 : 1.8}
            fill={markColor(mark)}
          />
        );
      })}

      <Label x={X0 - 6} y={V2_Y} anchor="end" size={9.5}>
        {isCutover ? copy.lane.v2Serve : copy.lane.v2}
      </Label>
      <line x1={X0} x2={X1} y1={V2_Y + 8} y2={V2_Y + 8} stroke={GRID} />
      {isCutover
        ? scene.calls
            .filter((call) => call.to <= now)
            .map((call, index) => (
              <line
                key={index}
                x1={x(call.from)}
                x2={x(call.from)}
                y1={V2_Y - 3}
                y2={V2_Y + 6}
                stroke={markColor("v2")}
                strokeWidth={1}
              />
            ))
        : compared.map((comparison, index) => (
            <line
              key={index}
              x1={x(comparison.at)}
              x2={x(comparison.at)}
              y1={comparison.isMatch ? V2_Y - 1 : V2_Y - 9}
              y2={V2_Y + 6}
              stroke={markColor(comparison.isMatch ? "match" : "mismatch")}
              strokeWidth={comparison.isMatch ? 1 : 1.8}
            />
          ))}
      <Axis endMs={scene.endMs} now={now} ended={ended} copy={copy} />
      <Legend marks={isCutover ? ["v1", "v2", "wrong"] : ["v1", "match", "mismatch"]} copy={copy} />
      {ended ? <Outcome text={outcome.text} tone={outcome.tone} /> : null}
    </>
  );
}

const MIRROR_ROWS_Y = { nginx: 74, envoy: 128 } as const;

function MirrorRun({ copy, elapsed }: { readonly copy: Copy; readonly elapsed: number }) {
  const endMs = MIRROR.endMs;
  const now = runTimeAt(endMs, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const x = (at: number) => timeX(endMs, at, X0, X1);
  const [nginx, envoy] = MIRROR.rows;
  return (
    <>
      {MIRROR.rows.map((row) => {
        const rowY = MIRROR_ROWS_Y[row.proxy];
        const done = row.requests.filter((r) => r.sent + r.latency <= now);
        return (
          <g key={row.proxy}>
            <Label x={X0 - 6} y={rowY} anchor="end" size={9.5}>
              {copy.proxy[row.proxy]}
            </Label>
            <Label x={X1} y={rowY - 16} anchor="end" size={9.5} mono weight={650} tone="on">
              {copy.counter.answered(done.length)}
            </Label>
            {row.requests.map((request, index) => {
              if (request.sent > now) return null;
              const end = Math.min(request.sent + request.latency, now);
              return (
                <rect
                  key={index}
                  x={x(request.sent)}
                  y={rowY - 7}
                  width={Math.max(0.6, x(end) - x(request.sent) - 0.5)}
                  height={14}
                  fill={request.sent + request.latency <= now ? markColor("v1") : GRID}
                />
              );
            })}
          </g>
        );
      })}
      <Axis endMs={endMs} now={now} ended={ended} copy={copy} />
      {ended ? (
        <Outcome
          text={copy.outcome.mirror(nginx.requests.length, envoy.requests.length)}
          tone="fail"
        />
      ) : null}
    </>
  );
}

const WRITE_PANELS = [
  { key: "unsafe", top: 52 },
  { key: "safe", top: 120 },
] as const;

function WritesRun({ copy, elapsed }: { readonly copy: Copy; readonly elapsed: number }) {
  const shown = Math.min(WRITES.orders, Math.ceil((elapsed / SCENE_TIMING.playMs) * WRITES.orders));
  const ended = elapsed >= SCENE_TIMING.playMs;
  const cell = (X1 - X0) / WRITES.orders;
  return (
    <>
      {WRITE_PANELS.map(({ key, top }) => {
        const writes = WRITES[key];
        const rows = writes.filter((w) => w.order < shown).length;
        return (
          <g key={key}>
            <Label x={X0} y={top - 10} anchor="start" size={9.5}>
              {copy.writes[key]}
            </Label>
            <Label x={X1} y={top - 10} anchor="end" size={9.5} mono weight={650} tone="on">
              {copy.counter.rows(rows)}
            </Label>
            {(["v1", "v2"] as const).map((by, row) => (
              <g key={by}>
                <Label x={X0 - 6} y={top + row * 16 + 6} anchor="end" size={9} mono>
                  {by === "v1" ? copy.writes.byV1 : copy.writes.byV2}
                </Label>
                {Array.from({ length: WRITES.orders }, (_, order) => {
                  const isWritten =
                    order < shown && writes.some((w) => w.order === order && w.by === by);
                  return (
                    <rect
                      key={order}
                      x={X0 + order * cell}
                      y={top + row * 16}
                      width={cell - 1}
                      height={12}
                      fill={!isWritten ? GRID : by === "v2" ? markColor("wrong") : markColor("v1")}
                    />
                  );
                })}
              </g>
            ))}
          </g>
        );
      })}
      {ended ? (
        <Outcome text={copy.outcome.writes(WRITES.unsafe.length, WRITES.safe.length)} tone="fail" />
      ) : null}
    </>
  );
}

/** One chapter's scene: a recorded run as user answers over v2 copies, proxy rows or ledger rows. */
export function DarkLaunchScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {scene === "mirror" ? (
        <MirrorRun copy={copy} elapsed={elapsed} />
      ) : scene === "writes" ? (
        <WritesRun copy={copy} elapsed={elapsed} />
      ) : (
        <LaneRun id={scene} copy={copy} elapsed={elapsed} />
      )}
    </Diagram>
  );
}
