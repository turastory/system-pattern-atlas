import { COPY } from "@/entities/pattern/catalog/state/copy";
import {
  replayFlags,
  replayTable,
  SHORTEST,
  THUMBNAIL,
  type Step,
} from "@/entities/pattern/catalog/state/simulation";
import { arrived, stepTone } from "@/entities/pattern/catalog/state/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const rowOf = (index: number) => 12 + index * 32;

/** One column of event chips: plain when accepted, red on a rule break, blue when rejected. */
function Chips({ x, steps, shown }: { x: number; steps: readonly Step[]; shown: number }) {
  return (
    <g>
      {steps.map((step, index) => {
        const tone = index < shown ? stepTone(step) : undefined;
        const marked = tone === "fail" || tone === "probe";
        return (
          <g key={`${step.event}-${index}`}>
            {index > 0 ? (
              <line
                x1={x + 36}
                y1={rowOf(index - 1) + 24}
                x2={x + 36}
                y2={rowOf(index)}
                stroke={WIRE}
                strokeWidth={0.8}
              />
            ) : null}
            <rect
              x={x}
              y={rowOf(index)}
              width={72}
              height={24}
              rx={3}
              fill={marked ? toneColor(tone) : ROLE_FILL.client}
              fillOpacity={marked ? 0.3 : 1}
              stroke={marked ? toneColor(tone) : INK}
              strokeWidth={0.8}
            />
            {index < shown ? (
              <rect
                x={x + 8}
                y={rowOf(index) + 9}
                width={step.accepted ? 40 : 18}
                height={6}
                rx={1}
                fill={marked ? toneColor(tone) : INK}
                fillOpacity={0.6}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The card loop: pay, cancel and ship reach two orders in turn. On the left (flags) all three are
 * accepted and ship turns red; on the right (transition table) ship is rejected and turns blue.
 */
export function StateThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const shown = arrived(SHORTEST.length, share);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Chips x={8} steps={replayFlags(SHORTEST).steps} shown={shown} />
          <line
            x1={88}
            y1={8}
            x2={88}
            y2={104}
            stroke={WIRE}
            strokeWidth={0.6}
            strokeDasharray="2 2"
          />
          <Chips x={96} steps={replayTable(SHORTEST)} shown={shown} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
