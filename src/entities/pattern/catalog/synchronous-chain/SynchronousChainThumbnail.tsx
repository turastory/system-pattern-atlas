import { ChainDiagram } from "@/entities/pattern/catalog/synchronous-chain/ChainDiagram";
import { COPY } from "@/entities/pattern/catalog/synchronous-chain/copy";
import {
  sceneRequest,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/synchronous-chain/simulation";
import { timeline } from "@/entities/pattern/catalog/synchronous-chain/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const REQ = sceneRequest("thumb");
const T = timeline(REQ);

/** The card loop: a request passes four services in a row and fails at the third. */
export function SynchronousChainThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const p = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <ChainDiagram
            req={REQ}
            t={T}
            p={p}
            x0={16}
            x1={160}
            y={46}
            spread={0}
            w={24}
            h={20}
            fontSize={10}
            labels={{ client: copy.client, broker: copy.broker }}
          />
          {p >= T.answerAt ? (
            <Label x={88} y={82} size={9.5} mono weight={700} tone="fail">
              {copy.failed}
            </Label>
          ) : null}
          <Label x={88} y={100} size={8.5} mono>
            {copy.thumbRate}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
