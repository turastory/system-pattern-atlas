import { CallRows } from "@/entities/pattern/catalog/fallacies-distributed/CallRows";
import { COPY } from "@/entities/pattern/catalog/fallacies-distributed/copy";
import { RECORDED } from "@/entities/pattern/catalog/fallacies-distributed/recordedRuns";
import {
  AXIS_MS,
  CAREFUL,
  FETCHES,
  SCENE_TIMING,
  type SceneId,
  sceneCalls,
  tally,
} from "@/entities/pattern/catalog/fallacies-distributed/simulation";
import {
  AXIS_COLOR,
  grouped,
  MESSAGE_COLOR,
  twoDecimals,
  WAIT_COLOR,
} from "@/entities/pattern/catalog/fallacies-distributed/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const T0 = 52;
const T1 = 258;
const ROW_Y = 48;
const ROW_H = 24;

type Copy = (typeof COPY)["ko" | "en"];

/** Chapters 1 to 4: five charge calls as timelines, with each call's outcome on the right. */
function CallsScene({
  copy,
  scene,
  progress,
}: {
  copy: Copy;
  scene: Exclude<SceneId, "latency">;
  progress: number;
}) {
  const calls = sceneCalls(scene);
  const nowMs = Math.min(1, progress / 0.85) * AXIS_MS;
  const isDone = progress >= 0.85;
  const timeoutMs = scene === "retry" || scene === "idempotent" ? CAREFUL.attemptTimeoutMs : 0;
  const total = tally(calls);
  const bottom = ROW_Y + calls.length * ROW_H;
  return (
    <Diagram width={WIDTH} height={bottom + 20} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      <Label x={X0} y={28} anchor="start" size={9}>
        {copy.legend}
      </Label>
      <line x1={T0} x2={T1} y1={bottom - 8} y2={bottom - 8} stroke={GRID} strokeWidth={0.8} />
      {calls.map((c, row) => {
        const y = ROW_Y + row * ROW_H;
        const isEnded = c.outcome === "hung" ? isDone : nowMs >= c.ms;
        return (
          <g key={row}>
            <Label x={X0} y={y + 3.5} anchor="start" size={9.5} mono tone="on">
              {copy.call(row + 1)}
            </Label>
            {isEnded ? (
              <Label
                x={X1}
                y={y + 3.5}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={c.outcome === "hung" ? "block" : c.charged > 1 ? "fail" : "on"}
              >
                {c.outcome === "hung"
                  ? copy.waiting
                  : c.charged > 1
                    ? copy.okCharged(c.charged)
                    : copy.ok(twoDecimals(c.ms))}
              </Label>
            ) : null}
          </g>
        );
      })}
      <CallRows
        calls={calls}
        timeoutMs={timeoutMs}
        nowMs={nowMs}
        axisMs={AXIS_MS}
        x0={T0}
        x1={T1}
        y0={ROW_Y}
        rowH={ROW_H}
        lane={3.2}
        stroke={1.6}
      />
      {!isDone ? (
        <line
          x1={T0 + (nowMs / AXIS_MS) * (T1 - T0)}
          x2={T0 + (nowMs / AXIS_MS) * (T1 - T0)}
          y1={ROW_Y - 10}
          y2={bottom - 8}
          stroke={AXIS_COLOR}
          strokeWidth={0.8}
        />
      ) : null}
      {isDone ? (
        <Label
          x={X0}
          y={bottom + 10}
          anchor="start"
          size={9.5}
          mono
          weight={700}
          tone={total.waiting > 0 ? "block" : total.charges > calls.length ? "fail" : "on"}
        >
          {copy.tally(total.ok, total.waiting, total.charges)}
        </Label>
      ) : null}
    </Diagram>
  );
}

const BAR_X = 104;
const BAR_W = 168;

/** Chapter 5: the recorded fetch times, per link, as bars against that link's slowest fetch. */
function LatencyScene({ copy, progress }: { copy: Copy; progress: number }) {
  const groups = (["lan", "wan"] as const).map((link) => {
    const recorded = RECORDED.fetch[link];
    const ms = { chatty: recorded.chattyMs, batch: recorded.batchMs, all: recorded.allMs };
    return { link, ms, max: Math.max(ms.chatty, ms.batch, ms.all) };
  });
  const count = groups.length * FETCHES.length;
  return (
    <Diagram width={WIDTH} height={182} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.latency}
      </Label>
      {groups.map((group, g) => {
        const top = 34 + g * 76;
        return (
          <g key={group.link}>
            <Label x={X0} y={top} anchor="start" size={9.5} mono tone="on" weight={700}>
              {copy.link[group.link]}
            </Label>
            {FETCHES.map((fetch, i) => {
              const index = g * FETCHES.length + i;
              const t = Math.max(0, Math.min(1, (progress * 1.25 - index / count) * count));
              const y = top + 10 + i * 18;
              const value = group.ms[fetch.name];
              return (
                <g key={fetch.name}>
                  <Label x={X0} y={y + 8} anchor="start" size={9} mono>
                    {copy.fetch[fetch.name]}
                  </Label>
                  <rect
                    x={BAR_X}
                    y={y}
                    width={Math.max(1, (value / group.max) * BAR_W * t)}
                    height={10}
                    fill={fetch.name === "batch" ? MESSAGE_COLOR : WAIT_COLOR}
                  />
                  {t >= 1 ? (
                    <Label x={X1} y={y + 8} anchor="end" size={9} mono weight={700} tone="on">
                      {copy.ms(grouped(value))}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping. */
export function FallaciesScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  return scene === "latency" ? (
    <LatencyScene copy={copy} progress={progress} />
  ) : (
    <CallsScene copy={copy} scene={scene} progress={progress} />
  );
}
