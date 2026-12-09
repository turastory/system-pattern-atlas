import { COPY } from "@/entities/pattern/catalog/cap-theorem/copy";
import { THUMBNAIL } from "@/entities/pattern/catalog/cap-theorem/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const NODES = [
  { name: "r1", x: 38, y: 28, nameDy: -20 },
  { name: "r2", x: 38, y: 78, nameDy: 20 },
  { name: "r3", x: 136, y: 54, nameDy: -20 },
] as const;
const CUT_X = 94;
const HALF_W = 20;
const HALF_H = 15;

/** Moments within each half of the loop, in ms. */
const CUT_AT = 500;
const WRITE_AT = 1100;
const READ_AT = 1900;

/**
 * The card loop: three replicas of a counter at 1. A partition cuts r3 off, r1 takes an
 * increment that only r2 sees, then a client reads r3. In the first half r3 is CP and doesn't
 * answer; in the second it is AP and answers the old value.
 */
export function CapTheoremThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const isAp = elapsed >= THUMBNAIL.halfMs;
  const t = elapsed % THUMBNAIL.halfMs;
  const cut = t >= CUT_AT;
  const written = t >= WRITE_AT;
  const read = t >= READ_AT;
  const value = (index: number) => (written && index < 2 ? 2 : 1);
  const r3Tone: Tone = read ? (isAp ? "fail" : "block") : "on";

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {[
            [0, 1],
            [0, 2],
            [1, 2],
          ].map(([a, b]) => {
            const from = NODES[a!]!;
            const to = NODES[b!]!;
            const across = b === 2;
            // Wires start and end at the node edges, so they never run under a node's text.
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const edge = Math.min(HALF_W / Math.abs(dx || 1e-9), HALF_H / Math.abs(dy || 1e-9));
            return (
              <line
                key={`${a}-${b}`}
                x1={from.x + dx * edge}
                y1={from.y + dy * edge}
                x2={to.x - dx * edge}
                y2={to.y - dy * edge}
                stroke={across && cut ? STATE.block.soft : WIRE}
                strokeWidth={1.4}
                strokeDasharray={across && cut ? "2 3" : undefined}
              />
            );
          })}
          {cut ? (
            <line
              x1={CUT_X}
              x2={CUT_X}
              y1={10}
              y2={96}
              stroke={STATE.block.strong}
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
          ) : null}
          {NODES.map((node, index) => {
            const tone = index === 2 ? r3Tone : "on";
            const state = tone === "fail" || tone === "block" ? STATE[tone] : undefined;
            return (
              <g key={node.name}>
                <rect
                  x={node.x - HALF_W + 2}
                  y={node.y - HALF_H + 2}
                  width={2 * HALF_W - 4}
                  height={2 * HALF_H - 4}
                  rx={6}
                  fill={state ? state.soft : ROLE_FILL.store}
                  stroke={state ? state.strong : INK}
                  strokeWidth={state ? 1.8 : 1.2}
                />
                <Label x={node.x} y={node.y + node.nameDy} size={7.5} weight={600}>
                  {node.name}
                </Label>
                <Label x={node.x} y={node.y + 0.5} size={10} mono weight={700} tone={tone}>
                  {index === 2 && read && !isAp ? "×" : String(value(index))}
                </Label>
              </g>
            );
          })}
          {written ? (
            <Label x={62} y={54} size={8} mono weight={700}>
              +1
            </Label>
          ) : null}
          {read ? (
            <Label x={170} y={104} anchor="end" size={9} weight={700} tone={r3Tone}>
              {isAp ? copy.thumb.ap : copy.thumb.cp}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
