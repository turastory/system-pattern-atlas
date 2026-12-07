import { COPY } from "@/entities/pattern/catalog/yagni/copy";
import { RECORDED } from "@/entities/pattern/catalog/yagni/recordedRuns";
import { summaryOf, THUMBNAIL } from "@/entities/pattern/catalog/yagni/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const MAX_W = 150;
const X = 14;

function Bar({
  y,
  value,
  max,
  grow,
  tone,
}: {
  readonly y: number;
  readonly value: number;
  readonly max: number;
  readonly grow: number;
  readonly tone: Tone;
}) {
  return (
    <rect
      x={X}
      y={y}
      width={Math.max(1, (MAX_W * value * grow) / max)}
      height={12}
      rx={2}
      fill={toneColor(tone)}
      fillOpacity={0.4}
      stroke={toneColor(tone)}
      strokeWidth={0.8}
    />
  );
}

/**
 * The card loop: two bars for the code each design carries (simple in blue, plugin in amber),
 * then two red bars for the lines the change that actually came touched in each.
 */
export function YagniThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const carry = Math.min(1, share / 0.4);
  const change = Math.min(1, Math.max(0, (share - 0.5) / 0.4));
  const { simple, plugin } = RECORDED.shape;
  const lines = (variant: "simple" | "plugin") => {
    const summary = summaryOf("stream", variant);
    return summary.added + summary.removed;
  };
  const max = plugin.codeLines;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Bar y={12} value={simple.codeLines} max={max} grow={carry} tone="probe" />
          <Bar y={28} value={plugin.codeLines} max={max} grow={carry} tone="block" />
          <line x1={X} y1={54} x2={X + MAX_W} y2={54} stroke={WIRE} strokeDasharray="2 2" />
          <Bar y={66} value={lines("simple")} max={max} grow={change} tone="fail" />
          <Bar y={82} value={lines("plugin")} max={max} grow={change} tone="fail" />
          <rect x={X - 8} y={66} width={4} height={12} rx={1} fill={toneColor("probe")} />
          <rect x={X - 8} y={82} width={4} height={12} rx={1} fill={toneColor("block")} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
