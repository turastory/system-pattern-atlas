import { COPY } from "@/entities/pattern/catalog/active-passive/copy";
import { RECORDED } from "@/entities/pattern/catalog/active-passive/recordedRuns";
import {
  failoverOf,
  THUMBNAIL_SCENARIO,
  TIMELINE_FROM,
  timelineAt,
  timelineEnd,
} from "@/entities/pattern/catalog/active-passive/simulation";
import { probeTone, stripX, type Strip } from "@/entities/pattern/catalog/active-passive/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded hot standby failover once. */
const RUN = failoverOf(RECORDED, THUMBNAIL_SCENARIO.kind);
const STRIP: Strip = { x: 16, w: 144, from: TIMELINE_FROM, to: timelineEnd(RUN) };
const LENGTH = (timelineEnd(RUN) - TIMELINE_FROM) * THUMBNAIL_SCENARIO.slow;
const P = { x: 40, y: 28 } as const;
const S = { x: 136, y: 28 } as const;
const APP = { x: 88, y: 92 } as const;

/**
 * The card loop: the recorded hot standby failover, through the same rows and stage helpers as the
 * chapter scenes. Probes turn red after the kill; after three misses the standby is promoted and
 * the app's writes move to it.
 */
export function ActivePassiveThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = TIMELINE_FROM + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const state = timelineAt(RUN, at);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [P.x + 22, P.y],
              [S.x - 22, S.y],
            ]}
            tone={state.primaryDown ? "idle" : "on"}
            weight={1}
            dashed
            arrow={false}
          />
          <Lane
            points={[
              [APP.x - 10, APP.y - 9],
              [P.x + 10, P.y + 11],
            ]}
            tone={state.primaryDown ? "fail" : "on"}
            weight={1.2}
            dashed={state.primaryDown}
          />
          <Lane
            points={[
              [APP.x + 10, APP.y - 9],
              [S.x - 10, S.y + 11],
            ]}
            tone={state.writing ? "on" : "idle"}
            weight={1.2}
            dashed={!state.writing}
          />
          <Node
            x={P.x}
            y={P.y}
            w={44}
            h={22}
            radius={4}
            role="store"
            {...(state.primaryDown ? { tone: "fail" as const } : {})}
          />
          <Node x={S.x} y={S.y} w={44} h={22} radius={4} role="store" />
          <Label x={P.x} y={P.y} size={8} mono tone="on">
            P
          </Label>
          <Label x={S.x} y={S.y} size={8} mono tone="on">
            S
          </Label>
          <Node x={APP.x} y={APP.y} w={30} h={16} radius={4} role="client" />
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={60}
            y2={60}
            stroke={GRID}
            strokeWidth={0.8}
          />
          {state.probes
            .filter((probe) => probe.at >= TIMELINE_FROM)
            .map((probe) => (
              <circle
                key={probe.at}
                cx={stripX(STRIP, probe.at)}
                cy={60}
                r={3}
                fill={toneColor(probeTone(probe))}
              />
            ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
