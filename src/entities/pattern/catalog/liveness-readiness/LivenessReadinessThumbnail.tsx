import { COPY } from "@/entities/pattern/catalog/liveness-readiness/copy";
import { RECORDED } from "@/entities/pattern/catalog/liveness-readiness/recordedRuns";
import {
  caseOf,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/liveness-readiness/simulation";
import { shown, stripX, type Strip } from "@/entities/pattern/catalog/liveness-readiness/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded hang once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const LIVEZ = RC.probes.filter((probe) => probe[2] === 0);
const FIRST_HANG = LIVEZ.find((probe) => probe[3] === 0)?.[0] ?? Infinity;
const RESTART = RC.starts.find((start) => start[0] > FIRST_HANG)?.[0] ?? Infinity;
const STRIP: Strip = { x: 14, w: 148, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;

/**
 * The card loop: the recorded hang, through the same rows and stage helpers as the chapter
 * scenes. /livez stops answering, three probes fail, and the kubelet restarts the container.
 */
export function LivenessReadinessThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const hung = at >= FIRST_HANG && at < RESTART;
  const restarted = at >= RESTART;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [58, 40],
              [118, 40],
            ]}
            tone={hung ? "fail" : "on"}
            weight={1.2}
            dashed={hung}
          />
          <Node x={36} y={40} w={44} h={24} radius={4} role="gate" />
          <Node
            x={140}
            y={40}
            w={44}
            h={24}
            radius={4}
            role="service"
            {...(hung ? { tone: "fail" as const } : restarted ? { tone: "block" as const } : {})}
          />
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={88}
            y2={88}
            stroke={GRID}
            strokeWidth={0.8}
          />
          {shown(LIVEZ, STRIP, at).map((probe) => (
            <circle
              key={probe[0]}
              cx={stripX(STRIP, probe[0])}
              cy={88}
              r={2.6}
              fill={probe[3] === 200 ? toneColor("on") : "none"}
              stroke={toneColor(probe[3] === 200 ? "on" : "fail")}
              strokeWidth={1.2}
            />
          ))}
          {restarted ? (
            <rect
              x={stripX(STRIP, RESTART) - 1}
              y={80}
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
