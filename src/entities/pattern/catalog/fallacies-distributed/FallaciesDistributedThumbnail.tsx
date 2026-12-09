import { CallRows } from "@/entities/pattern/catalog/fallacies-distributed/CallRows";
import { COPY } from "@/entities/pattern/catalog/fallacies-distributed/copy";
import {
  AXIS_MS,
  sceneCalls,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/fallacies-distributed/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CALLS = sceneCalls("naive");

/**
 * The card loop: five charge calls; call 3 loses its request and call 5 its reply, and the naive
 * client waits on both until the end of the loop.
 */
export function FallaciesDistributedThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const nowMs = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * AXIS_MS;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={22} x2={22} y1={14} y2={98} stroke={GRID} strokeWidth={1} />
          <CallRows
            calls={CALLS}
            timeoutMs={0}
            nowMs={nowMs}
            axisMs={AXIS_MS}
            x0={22}
            x1={160}
            y0={20}
            rowH={18}
            lane={3}
            stroke={1.6}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
