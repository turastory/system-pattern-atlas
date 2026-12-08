import { COPY } from "@/entities/pattern/catalog/code-review/copy";
import { STEPS } from "@/entities/pattern/catalog/code-review/recordedRuns";
import { sizeOf, THUMBNAIL } from "@/entities/pattern/catalog/code-review/simulation";
import { rowLayout, teamFill } from "@/entities/pattern/catalog/code-review/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X = 10;
const SCALE = 0.6;

function Dot({ x, y, owner }: { readonly x: number; readonly y: number; readonly owner: string }) {
  return <circle cx={x} cy={y} r={4} fill={teamFill(owner)} stroke={INK} strokeWidth={0.8} />;
}

/**
 * The card loop: the big pull request grows as one block with five owner dots, then the same
 * lines appear as five small blocks with one owner dot each.
 */
export function CodeReviewThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = time / THUMBNAIL.periodMs;
  const big = sizeOf("big");
  const grow = Math.min(1, share / 0.35);
  const small = STEPS.map(sizeOf);
  const shownSmall =
    share < 0.45 ? 0 : Math.min(small.length, Math.floor((share - 0.45) / 0.07) + 1);
  const widths = small.map((pr) => pr.lines * SCALE);
  const lefts = rowLayout(widths, X, 4);
  const blocks = small.map((pr, i) => ({ pr, x: lefts[i] ?? X, w: widths[i] ?? 0 }));
  const bigW = big.lines * SCALE * grow;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect
            x={X}
            y={14}
            width={Math.max(1, bigW)}
            height={18}
            rx={3}
            fill={teamFill("@shop/leads")}
            stroke={INK}
            strokeWidth={0.8}
          />
          {grow >= 1
            ? big.owners.map((owner, i) => (
                <Dot key={owner} x={X + 6 + i * 12} y={42} owner={owner} />
              ))
            : null}
          {blocks.slice(0, shownSmall).map(({ pr, x: bx, w }) => (
            <g key={pr.name}>
              <rect
                x={bx}
                y={66}
                width={w}
                height={18}
                rx={3}
                fill={teamFill(pr.owners[0] ?? "")}
                stroke={INK}
                strokeWidth={0.8}
              />
              <Dot x={bx + w / 2} y={94} owner={pr.owners[0] ?? ""} />
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
