import { COPY } from "@/entities/pattern/catalog/vector-clock/copy";
import {
  clockText,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/vector-clock/simulation";
import { versionTone } from "@/entities/pattern/catalog/vector-clock/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { PAPER, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_PARAMS);
const CHIP = { w: 76, h: 36 } as const;
/** Short words for the cart values, so a chip fits on the card. */
const SHORT: Record<string, string> = {
  milk: "milk",
  "milk,eggs": "+eggs",
  "milk,bread": "+bread",
  "milk,eggs,bread": "+eggs +bread",
};

/**
 * The card loop: the store's versions of one cart. Alice's and Bob's concurrent carts stay side
 * by side in amber with clocks neither of which covers the other; Carol's merged cart replaces
 * both.
 */
export function VectorClockThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, TRACE.endsAt);
  const state = stateAt(TRACE, now);
  const tone = versionTone(state);
  const count = state.versions.length;
  const w = count > 1 ? CHIP.w : 104;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect
            x={6}
            y={16}
            width={164}
            height={80}
            rx={8}
            fill="none"
            stroke={WIRE}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          {state.versions.map((version, index) => {
            const x = count > 1 ? 10 + index * (CHIP.w + 4) : 88 - w / 2;
            return (
              <g key={`${version.value}-${index}`}>
                <rect
                  x={x}
                  y={56 - CHIP.h / 2}
                  width={w}
                  height={CHIP.h}
                  rx={5}
                  fill={tone === "block" ? STATE.block.soft : PAPER}
                  stroke={toneColor(tone)}
                  strokeWidth={1.1}
                />
                <Label x={x + w / 2} y={48} size={9} weight={700} tone="on">
                  {SHORT[version.value] ?? version.value}
                </Label>
                <Label x={x + w / 2} y={64} size={8.5} mono tone={tone}>
                  {clockText(version.clock)}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
