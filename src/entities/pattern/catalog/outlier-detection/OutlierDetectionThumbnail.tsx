import { COPY } from "@/entities/pattern/catalog/outlier-detection/copy";
import { RECORDED } from "@/entities/pattern/catalog/outlier-detection/recordedRuns";
import {
  B,
  caseOf,
  ejections,
  HOSTS,
  isOk,
  THUMBNAIL_SCENARIO,
  towardB,
} from "@/entities/pattern/catalog/outlier-detection/simulation";
import {
  hostYs,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/outlier-detection/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const OUT = ejections(RC, B)[0]?.from ?? Infinity;
const TOWARD_B = towardB(RC);
const STRIP: Strip = { x: 14, w: 148, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const ENVOY = { x: 36, y: 42 } as const;
const HOST_Y = hostYs(HOSTS.length, 12, 72);
const HOST_X = 144;

/**
 * The card loop: the recorded consecutive 5xx case, through the same rows and stage helpers as
 * the chapter scenes. b starts failing while its health check passes, and after five 503s in a
 * row Envoy ejects it.
 */
export function OutlierDetectionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const broken = at >= 0;
  const ejected = at >= OUT;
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
                    [HOST_X - 16, y],
                  ]}
                  tone={isB && ejected ? "idle" : isB && broken ? "fail" : "on"}
                  weight={1}
                  dashed={isB && ejected}
                />
                <Node
                  x={HOST_X}
                  y={y}
                  w={30}
                  h={11}
                  radius={3}
                  role="service"
                  {...(isB && broken
                    ? { tone: ejected ? ("block" as const) : ("fail" as const) }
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
          {ejected ? (
            <rect
              x={stripX(STRIP, OUT)}
              y={100}
              width={Math.max(1, stripX(STRIP, at) - stripX(STRIP, OUT))}
              height={3}
              fill={toneColor("block")}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
