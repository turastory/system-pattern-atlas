import { COPY } from "@/entities/pattern/catalog/causal-consistency/copy";
import {
  inFlight,
  REPLICAS,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
  type ReplicaName,
} from "@/entities/pattern/catalog/causal-consistency/simulation";
import {
  chipState,
  chipTone,
  FORUM_WRITE,
} from "@/entities/pattern/catalog/causal-consistency/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRACE = run(THUMBNAIL_PARAMS);
const CENTER: Record<ReplicaName, Point> = { r1: [36, 28], r2: [140, 28], r3: [88, 82] };
const BOX = { w: 60, h: 34 } as const;
const KEYS = ["post", "reply"] as const;

function wire(from: ReplicaName, to: ReplicaName): readonly Point[] {
  const [a, b] = [CENTER[from], CENTER[to]];
  const edge = (p: Point, q: Point): Point => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const scale = Math.min(BOX.w / 2 / Math.abs(dx || 1e-9), BOX.h / 2 / Math.abs(dy || 1e-9));
    return [p[0] + dx * scale, p[1] + dy * scale];
  };
  return [edge(a, b), edge(b, a)];
}

/**
 * The card loop: Alice's question and Bob's reply travel to r3, the reply arrives first and
 * waits there (amber, dashed) until the question arrives, then r3 shows both.
 */
export function CausalConsistencyThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, TRACE.endsAt);
  const state = stateAt(TRACE, now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(
            [
              ["r1", "r2"],
              ["r1", "r3"],
              ["r2", "r3"],
            ] as const
          ).map(([from, to]) => (
            <Lane
              key={`${from}-${to}`}
              points={wire(from, to)}
              tone="idle"
              weight={1}
              arrow={false}
            />
          ))}
          {inFlight(TRACE, now).map((message) => (
            <Packet
              key={`${message.id}-${message.to}`}
              points={wire(message.from, message.to)}
              t={message.t}
              r={3.5}
            />
          ))}
          {REPLICAS.map((replica) => {
            const [x, y] = CENTER[replica];
            return (
              <g key={replica}>
                <rect
                  x={x - BOX.w / 2}
                  y={y - BOX.h / 2}
                  width={BOX.w}
                  height={BOX.h}
                  rx={5}
                  fill={ROLE_FILL.store}
                  stroke={INK}
                  strokeWidth={1}
                />
                {KEYS.map((key, index) => {
                  const chip = chipState(
                    state.replicas[replica],
                    key,
                    (name) => FORUM_WRITE[name] ?? "",
                  );
                  const tone = chipTone(chip);
                  const cx = x - 13.5 + index * 27;
                  return (
                    <g key={key}>
                      <rect
                        x={cx - 13}
                        y={y - 8}
                        width={26}
                        height={16}
                        rx={3}
                        fill={tone === "block" ? STATE.block.soft : PAPER}
                        stroke={tone === "block" ? STATE.block.strong : tone === "on" ? INK : WIRE}
                        strokeWidth={0.9}
                        strokeDasharray={chip.kind === "applied" ? undefined : "2 1.5"}
                      />
                      <text
                        x={cx}
                        y={y + 0.5}
                        fontSize={7.5}
                        fontWeight={chip.kind === "applied" ? 650 : 400}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill={tone === "block" ? STATE.block.ink : tone === "on" ? INK : FAINT}
                      >
                        {copy.thumbKeys[key]}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
