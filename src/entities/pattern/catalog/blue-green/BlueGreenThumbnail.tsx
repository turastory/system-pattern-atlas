import { COPY } from "@/entities/pattern/catalog/blue-green/copy";
import { BLUE, GREEN, THUMB_SWITCH, timeX } from "@/entities/pattern/catalog/blue-green/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_000;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const ROUTER = { x: 12, y: 34, w: 30, h: 24 };
const ENVS = [
  { color: BLUE, y: 14 },
  { color: GREEN, y: 54 },
] as const;
const ENV_X = 118;
const ENV_W = 46;
const ENV_H = 24;
const BUCKETS = 40;
const BAR_Y = 104;

/**
 * The card loop: requests stream from the router to blue while green stands idle beside it; at
 * the recorded switch moment the stream moves to green and the timeline below never turns red.
 */
export function BlueGreenThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const runMs = Math.min(1, elapsed / PLAY_MS) * THUMB_SWITCH.endMs;
  const live = runMs >= THUMB_SWITCH.switchMs ? 1 : 0;
  const from = { x: ROUTER.x + ROUTER.w, y: ROUTER.y + ROUTER.h / 2 };
  const to = (index: number) => ({ x: ENV_X, y: ENVS[index]!.y + ENV_H / 2 });
  const dots = [0, 1, 2, 3].map((i) => (((elapsed / 600 + i / 4) % 1) + 1) % 1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect
            x={ROUTER.x}
            y={ROUTER.y}
            width={ROUTER.w}
            height={ROUTER.h}
            rx={3}
            fill={ROLE_FILL.gate}
            stroke={INK}
            strokeWidth={0.8}
          />
          {ENVS.map((env, index) => {
            const end = to(index);
            const isLive = index === live;
            return (
              <g key={env.color}>
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={isLive ? env.color : GRID}
                  strokeWidth={isLive ? 1.4 : 0.8}
                  strokeDasharray={isLive ? undefined : "2 2"}
                />
                <rect
                  x={ENV_X}
                  y={env.y}
                  width={ENV_W}
                  height={ENV_H}
                  rx={3}
                  fill={ROLE_FILL.service}
                  stroke={env.color}
                  strokeWidth={isLive ? 1.6 : 0.8}
                />
                {[0, 1, 2].map((slot) => (
                  <rect
                    key={slot}
                    x={ENV_X + 7 + slot * 12}
                    y={env.y + 8}
                    width={8}
                    height={8}
                    fill={env.color}
                    opacity={isLive ? 1 : 0.35}
                  />
                ))}
                {isLive
                  ? dots.map((t, i) => (
                      <circle
                        key={i}
                        cx={from.x + (end.x - from.x) * t}
                        cy={from.y + (end.y - from.y) * t}
                        r={2}
                        fill={env.color}
                      />
                    ))
                  : null}
              </g>
            );
          })}
          <line x1={12} x2={164} y1={BAR_Y} y2={BAR_Y} stroke={WIRE} strokeWidth={0.8} />
          {Array.from({ length: BUCKETS }, (_, i) => {
            const at = (i * THUMB_SWITCH.endMs) / BUCKETS;
            if (at > runMs) return null;
            return (
              <rect
                key={i}
                x={timeX(THUMB_SWITCH.endMs, at, 12, 164)}
                y={BAR_Y - 12}
                width={2.8}
                height={12}
                fill={at >= THUMB_SWITCH.switchMs ? GREEN : BLUE}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
