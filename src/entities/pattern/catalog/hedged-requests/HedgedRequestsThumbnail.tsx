import { COPY } from "@/entities/pattern/catalog/hedged-requests/copy";
import {
  REPLICAS,
  replay,
  THUMBNAIL_SCENARIO,
  type ReplicaId,
} from "@/entities/pattern/catalog/hedged-requests/simulation";
import {
  copyMarks,
  latencyBars,
  REPLICA_TONE,
  replicaState,
  TIME_SCALE,
} from "@/entities/pattern/catalog/hedged-requests/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, MUTED, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const { params, runMs, stillAtMs } = THUMBNAIL_SCENARIO;
const RUN_REAL_MS = runMs / TIME_SCALE;
const PERIOD_MS = RUN_REAL_MS + 1000;
const CLIENT = { x: 24, y: 34 } as const;
const REPLICA_X = 150;
const REPLICA_Y: Record<ReplicaId, number> = { A: 12, B: 34, C: 56 };
const STRIP = { x: 8, w: 160, base: 104, h: 28 } as const;
const MAX_MS = 1000;

const lane = (replica: ReplicaId): readonly Point[] => [
  [CLIENT.x + 18, CLIENT.y],
  [REPLICA_X - 19, REPLICA_Y[replica]],
];

/**
 * The card loop: the same model, stage helpers and copy as the story, replaying the thumbnail
 * scenario. Replica B pauses, the read stuck there gets a copy to C after hedgingDelay, and the
 * latency bars under it stay low.
 */
export function HedgedRequestsThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(PERIOD_MS, stillAtMs / TIME_SCALE);
  const sim = replay(params, Math.min(time, RUN_REAL_MS) * TIME_SCALE);
  const marks = copyMarks(sim);
  const bars = latencyBars(sim);
  const barW = Math.max(1.5, (STRIP.w * params.intervalMs) / runMs - 2);
  const barH = (ms: number) => Math.max(1, (Math.min(ms, MAX_MS) / MAX_MS) * STRIP.h);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {REPLICAS.map((replica) => (
            <Lane
              key={replica}
              points={lane(replica)}
              tone={
                marks.some((mark) => mark.replica === replica && mark.tone === "probe")
                  ? "probe"
                  : "idle"
              }
              weight={1}
            />
          ))}
          <Node
            x={CLIENT.x}
            y={CLIENT.y}
            w={34}
            h={28}
            radius={6}
            role="client"
            glyph="client"
            glyphScale={0.65}
          />
          {REPLICAS.map((replica) => (
            <Node
              key={replica}
              x={REPLICA_X}
              y={REPLICA_Y[replica]}
              w={36}
              h={18}
              radius={4}
              role="service"
              tone={REPLICA_TONE[replicaState(sim, replica)]}
              label={replica}
              fontSize={9}
            />
          ))}
          {marks.map((mark) => {
            const points = lane(mark.replica);
            if (mark.phase === "wait") {
              return (
                <circle
                  key={mark.id}
                  cx={REPLICA_X - 22 - mark.slot * 5.5}
                  cy={REPLICA_Y[mark.replica] + 6}
                  r={2.2}
                  fill={mark.tone === "probe" ? toneColor("probe") : MUTED}
                />
              );
            }
            return (
              <Packet
                key={mark.id}
                points={points}
                t={mark.phase === "out" ? mark.t : 1 - mark.t}
                tone={mark.tone}
                r={2.4}
              />
            );
          })}
          <path d={`M${STRIP.x} ${STRIP.base + 0.5}H${STRIP.x + STRIP.w}`} stroke={GRID} />
          {bars.map((bar) => {
            const h = barH(bar.latencyMs);
            return (
              <rect
                key={bar.id}
                x={STRIP.x + (bar.startAt / runMs) * STRIP.w}
                y={STRIP.base - h}
                width={barW}
                height={h}
                rx={0.8}
                fill={bar.tone === "probe" ? toneColor("probe") : bar.done ? FAINT : "none"}
                stroke={bar.done ? "none" : MUTED}
                strokeWidth={0.8}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
