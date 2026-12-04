import { COPY } from "@/entities/pattern/catalog/linearizability/copy";
import {
  HISTORIES,
  phaseAt,
  THUMBNAIL_HISTORY,
  THUMBNAIL_SCENARIO,
  verdictOf,
} from "@/entities/pattern/catalog/linearizability/simulation";
import {
  clampCenter,
  opTone,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/linearizability/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const HISTORY = HISTORIES[THUMBNAIL_HISTORY];
const VERDICT = verdictOf(HISTORY);
const LANE_Y: Record<string, number> = { A: 30, B: 70 };
const X0 = 30;
const X1 = 168;

/**
 * The card loop: the recorded PostgreSQL run. A's commit on the primary returns, then B's read
 * on the streaming replica starts and comes back with the old value, and its bar turns red.
 */
export function LinearizabilityThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const share = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs);
  const now = HISTORY.startMs + share * (HISTORY.endMs - HISTORY.startMs);
  const ended = share >= 1;
  const x = (t: number) => timeX(HISTORY, t, X0, X1);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {HISTORY.lanes.map((lane) => (
            <TxLane
              key={lane}
              x={4}
              y={LANE_Y[lane]!}
              w={164}
              label={lane}
              chipWidth={20}
              fontSize={8}
            />
          ))}
          {HISTORY.ops.map((op) => {
            const phase = phaseAt(op, now);
            if (phase === "pending") return null;
            const y = LANE_Y[op.lane]!;
            const from = x(op.invokedAt);
            const to = Math.max(from + 2, x(Math.min(now, op.respondedAt)));
            const tone = opTone(op, phase, VERDICT);
            const value =
              op.kind === "write" ? `v = ${op.value}` : phase === "done" ? `v: ${op.value}` : "";
            const node = op.lane === "A" ? copy.thumb.primary : copy.thumb.replica;
            const at = (text: string, size: number) =>
              clampCenter((from + to) / 2, textWidth(text, size), X0, 174);
            return (
              <g key={op.id}>
                <rect
                  x={from}
                  y={y - 5}
                  width={to - from}
                  height={10}
                  rx={2.5}
                  fill={tone === "fail" ? STATE.fail.soft : "white"}
                  stroke={toneColor(tone)}
                  strokeWidth={1.2}
                />
                <Label x={at(value, 8)} y={y - 13} size={8} mono weight={600} tone={tone}>
                  {op.kind === "write"
                    ? `v = ${op.value}`
                    : phase === "done"
                      ? `v: ${op.value}`
                      : ""}
                </Label>
                <Label x={at(node, 7)} y={y + 13} size={7}>
                  {node}
                </Label>
              </g>
            );
          })}
          {ended ? (
            <Label x={170} y={100} anchor="end" size={10} weight={700} tone="fail">
              {copy.thumb.stale}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
