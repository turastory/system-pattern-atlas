import { COPY } from "@/entities/pattern/catalog/active-active/copy";
import { RECORDED } from "@/entities/pattern/catalog/active-active/recordedRuns";
import {
  lbRunOf,
  lbStateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/active-active/simulation";
import { percent, utilTone } from "@/entities/pattern/catalog/active-active/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Meter, Node } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded run once. */
const RUN = lbRunOf(RECORDED, THUMBNAIL_SCENARIO.rate);
const LENGTH = RUN.endsAt / THUMBNAIL_SCENARIO.fast;
const ROW_Y = { b1: 34, b2: 80 } as const;

/**
 * The card loop: the recorded 60 requests a second run, through the same rows and stage helpers
 * as the chapter scenes. Both meters sit near 30%; b2 stops at 6 s and b1's meter doubles.
 */
export function ActiveActiveThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const state = lbStateAt(RUN, Math.min(time, LENGTH) * THUMBNAIL_SCENARIO.fast);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Node x={24} y={57} w={28} h={20} radius={4} role="gate" />
          {(["b1", "b2"] as const).map((name) => {
            const down = name === "b2" && state.b2Down;
            const util = state.util[name];
            return (
              <g key={name}>
                <Lane
                  points={[
                    [40, 57 + (ROW_Y[name] - 57) * 0.3],
                    [64, ROW_Y[name]],
                  ]}
                  tone={down ? "fail" : "on"}
                  weight={1}
                  dashed={down}
                />
                <Node
                  x={80}
                  y={ROW_Y[name]}
                  w={30}
                  h={20}
                  radius={4}
                  role="service"
                  {...(down ? { tone: "fail" as const } : {})}
                />
                <Label x={80} y={ROW_Y[name]} size={8} mono tone="on">
                  {name}
                </Label>
                <Meter
                  x={102}
                  y={ROW_Y[name] - 2}
                  w={42}
                  h={4}
                  value={util}
                  tone={utilTone(util, down)}
                />
                <Label
                  x={170}
                  y={ROW_Y[name]}
                  anchor="end"
                  size={8}
                  mono
                  tone={utilTone(util, down)}
                >
                  {percent(util)}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
