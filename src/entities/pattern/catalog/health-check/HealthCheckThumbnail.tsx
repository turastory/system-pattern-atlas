import { COPY } from "@/entities/pattern/catalog/health-check/copy";
import { RECORDED } from "@/entities/pattern/catalog/health-check/recordedRuns";
import {
  B,
  caseOf,
  HOSTS,
  isOk,
  removedAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/health-check/simulation";
import { shownRequests, stripX, type Strip } from "@/entities/pattern/catalog/health-check/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded crash once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const OUT = removedAt(RC, B) ?? Infinity;
const TOWARD_B = RC.requests.filter((request) => request[1] === B || request[1] === -1);
const STRIP: Strip = { x: 14, w: 148, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const ENVOY = { x: 36, y: 42 } as const;
const HOST_Y = [18, 42, 66] as const;
const HOST_X = 142;

/**
 * The card loop: the recorded crash with unhealthy_threshold 3, through the same rows and stage
 * helpers as the chapter scenes. b dies, the requests sent to it fail, and after three failed
 * probes Envoy stops sending to b.
 */
export function HealthCheckThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const killed = at >= 0;
  const removed = at >= OUT;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {HOSTS.map((host, index) => {
            const isB = index === B;
            const y = HOST_Y[index] ?? 0;
            return (
              <g key={host}>
                <Lane
                  points={[
                    [ENVOY.x + 20, ENVOY.y],
                    [HOST_X - 18, y],
                  ]}
                  tone={isB && removed ? "idle" : isB && killed ? "fail" : "on"}
                  weight={1.1}
                  dashed={isB && removed}
                />
                <Node
                  x={HOST_X}
                  y={y}
                  w={34}
                  h={18}
                  radius={4}
                  role="service"
                  {...(isB && killed
                    ? { tone: removed ? ("block" as const) : ("fail" as const) }
                    : {})}
                />
              </g>
            );
          })}
          <Node x={ENVOY.x} y={ENVOY.y} w={40} h={24} radius={4} role="gate" />
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={94}
            y2={94}
            stroke={GRID}
            strokeWidth={0.8}
          />
          {shownRequests(TOWARD_B, STRIP, at).map((request) => (
            <line
              key={request[0]}
              x1={stripX(STRIP, request[0])}
              x2={stripX(STRIP, request[0])}
              y1={90}
              y2={98}
              stroke={toneColor(isOk(request) ? "on" : "fail")}
              strokeWidth={1.2}
            />
          ))}
          {removed ? (
            <rect
              x={stripX(STRIP, OUT) - 1}
              y={86}
              width={2}
              height={16}
              fill={toneColor("block")}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
