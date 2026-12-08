import { COPY } from "@/entities/pattern/catalog/mutation-testing/copy";
import { RECORDED, type Suite } from "@/entities/pattern/catalog/mutation-testing/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/mutation-testing/simulation";
import { litCount, mutantTone } from "@/entities/pattern/catalog/mutation-testing/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PER_ROW = 10;
const CELL = 9;
const GAP = 3;
const X = 28;

function Block({
  suite,
  y,
  share,
}: {
  readonly suite: Suite;
  readonly y: number;
  readonly share: number;
}) {
  const mutants = RECORDED.mutants[suite];
  const lit = litCount(mutants.length, share);
  return (
    <g>
      {mutants.map((mutant, index) => {
        const tone = index < lit ? mutantTone(mutant.status) : undefined;
        return (
          <rect
            key={index}
            x={X + (index % PER_ROW) * (CELL + GAP)}
            y={y + Math.floor(index / PER_ROW) * (CELL + GAP)}
            width={CELL}
            height={CELL}
            rx={2}
            fill={tone === "fail" ? toneColor("fail") : tone === "on" ? FAINT : PAPER}
            stroke={tone ? "none" : GRID}
          />
        );
      })}
    </g>
  );
}

/**
 * The card loop: the 29 mutants of cart.ts lit in source order, first under the weak suite
 * (top) and then under the strengthened one (bottom); red cells survived.
 */
export function MutationTestingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  const weak = Math.min(1, share / 0.45);
  const strong = Math.min(1, Math.max(0, (share - 0.5) / 0.45));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Block suite="weak" y={10} share={weak} />
          <line
            x1={X}
            y1={55}
            x2={X + PER_ROW * (CELL + GAP) - GAP}
            y2={55}
            stroke={WIRE}
            strokeDasharray="2 2"
          />
          <Block suite="strong" y={64} share={strong} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
