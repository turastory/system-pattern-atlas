import { COPY } from "@/entities/pattern/catalog/hyrums-law/copy";
import { CHANGES } from "@/entities/pattern/catalog/hyrums-law/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/hyrums-law/simulation";
import { landed } from "@/entities/pattern/catalog/hyrums-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

function Cell({ x, y, w, tone }: { x: number; y: number; w: number; tone?: "fail" | "block" }) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={12}
      rx={2}
      fill={tone ? STATE[tone].soft : ROLE_FILL.worker}
      stroke={tone ? STATE[tone].strong : INK}
      strokeWidth={tone ? 1.2 : 0.8}
    />
  );
}

/**
 * The card loop: five behaviour rows, each read by a consumer that reads past the contract
 * (dashed link) and one that reads only the contract (right column). The release changes the rows one by
 * one; the dashed reader of each changed row turns red.
 */
export function HyrumsLawThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {CHANGES.map((change, row) => {
            const y = 12 + row * 18;
            const changed = landed(change, share);
            return (
              <g key={change}>
                <Cell x={14} y={y} w={46} tone={changed ? "block" : undefined} />
                <line
                  x1={60}
                  y1={y + 4}
                  x2={92}
                  y2={y + 4}
                  stroke={changed ? STATE.fail.strong : WIRE}
                  strokeDasharray="2 2"
                />
                <Cell x={92} y={y} w={34} tone={changed ? "fail" : undefined} />
                <Cell x={132} y={y} w={30} />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
