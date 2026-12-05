import { COPY } from "@/entities/pattern/catalog/gossip-protocol/copy";
import { RECORDED } from "@/entities/pattern/catalog/gossip-protocol/recordedRuns";
import {
  spreadRuns,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/gossip-protocol/simulation";
import { heardBy, ringPoint } from "@/entities/pattern/catalog/gossip-protocol/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { PAPER, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded broadcast once. */
const RECEIPTS =
  spreadRuns(RECORDED).find(
    (run) => run.n === THUMBNAIL_SCENARIO.n && run.run === THUMBNAIL_SCENARIO.run,
  )?.receipts ?? [];
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;

/**
 * The card loop: one recorded memberlist broadcast in 16 nodes, through the same rows and ring
 * helpers as the chapter scenes. Nodes turn ink as they hear the message.
 */
export function GossipThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const heard = heardBy(RECEIPTS, at);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {Array.from({ length: THUMBNAIL_SCENARIO.n }, (_, index) => {
            const [x, y] = ringPoint([88, 56], 40, index, THUMBNAIL_SCENARIO.n);
            const on = heard.has(index);
            const source = index === 0;
            return (
              <circle
                key={index}
                cx={x}
                cy={y}
                r={5}
                fill={source ? STATE.probe.strong : on ? toneColor("on") : PAPER}
                stroke={source ? STATE.probe.strong : on ? toneColor("on") : WIRE}
                strokeWidth={1.2}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
