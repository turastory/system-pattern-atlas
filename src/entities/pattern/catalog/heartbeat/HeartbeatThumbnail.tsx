import { COPY } from "@/entities/pattern/catalog/heartbeat/copy";
import { RECORDED } from "@/entities/pattern/catalog/heartbeat/recordedRuns";
import {
  caseOf,
  FIXED_TIMEOUT_MS,
  THUMBNAIL_SCENARIO,
  timeoutRun,
} from "@/entities/pattern/catalog/heartbeat/simulation";
import {
  shownArrivals,
  silenceAt,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/heartbeat/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded quiet crash once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const RUN = timeoutRun(RC, FIXED_TIMEOUT_MS);
const STRIP: Strip = { x: 16, w: 144, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const S = { x: 40, y: 34 } as const;
const M = { x: 136, y: 34 } as const;

/**
 * The card loop: the recorded quiet crash, through the same rows, detector and stage helpers as
 * the chapter scenes. Heartbeats stop at SIGKILL; the monitor's ring runs down over the 300 ms
 * timeout and the sender is marked dead.
 */
export function HeartbeatThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const killed = at >= 0;
  const dead = at >= RUN.suspectedAt;
  const silence = silenceAt(RC.arrivals, at);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [S.x + 24, S.y],
              [M.x - 24, M.y],
            ]}
            tone={killed ? "idle" : "on"}
            weight={1.2}
            dashed={killed}
          />
          <Node
            x={S.x}
            y={S.y}
            w={44}
            h={24}
            radius={4}
            role="service"
            {...(killed ? { tone: "fail" as const } : {})}
          />
          <Node
            x={M.x}
            y={M.y}
            w={44}
            h={24}
            radius={4}
            role="worker"
            countdown={dead ? 0 : Math.max(0, 1 - silence / FIXED_TIMEOUT_MS)}
            {...(dead ? { tone: "block" as const } : {})}
          />
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={84}
            y2={84}
            stroke={GRID}
            strokeWidth={0.8}
          />
          {shownArrivals(RC.arrivals, STRIP, at).map((arrival) => (
            <circle
              key={arrival}
              cx={stripX(STRIP, arrival)}
              cy={84}
              r={2.6}
              fill={toneColor("on")}
            />
          ))}
          {dead ? (
            <rect
              x={stripX(STRIP, RUN.suspectedAt) - 1}
              y={77}
              width={2}
              height={14}
              fill={toneColor("block")}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
