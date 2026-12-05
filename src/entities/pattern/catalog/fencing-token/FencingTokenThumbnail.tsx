import { COPY } from "@/entities/pattern/catalog/fencing-token/copy";
import {
  LEASE_MS,
  LOCK_SCENES,
  runTimeAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/fencing-token/simulation";
import { overwrites, timeX, writeTone } from "@/entities/pattern/catalog/fencing-token/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = LOCK_SCENES[THUMBNAIL_SCENE];
const LANE_Y = { A: 30, B: 60, store: 90 } as const;
const X0 = 40;
const X1 = 170;

/**
 * The card loop: the recorded fenced run. A takes token 6 and stops, B takes token 7 and
 * writes, and the store refuses A's late write.
 */
export function FencingTokenThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = runTimeAt(SCENE, elapsed, THUMBNAIL_SCENARIO.playMs);
  const x = (at: number) => timeX(SCENE, at, X0, X1);
  const lateWrite = SCENE.clients[0].write;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SCENE.clients.map((client) => {
            if (now < client.acquiredAt) return null;
            const leaseEnd = client.id === "A" ? client.acquiredAt + LEASE_MS : SCENE.endMs;
            const from = x(client.acquiredAt);
            return (
              <rect
                key={`lease-${client.id}`}
                x={from}
                y={LANE_Y[client.id] + 7}
                width={Math.max(1, x(Math.min(now, leaseEnd)) - from)}
                height={3}
                fill={STATE.probe.soft}
                stroke={STATE.probe.strong}
                strokeWidth={0.6}
              />
            );
          })}
          {SCENE.clients.map((client) =>
            client.stopped && now >= client.stopped.from ? (
              <rect
                key={`stop-${client.id}`}
                x={x(client.stopped.from)}
                y={LANE_Y[client.id] - 6}
                width={Math.max(1, x(Math.min(now, client.stopped.to)) - x(client.stopped.from))}
                height={12}
                fill={STATE.block.soft}
                stroke={STATE.block.strong}
                strokeWidth={0.6}
                strokeDasharray="3 2"
                opacity={0.7}
              />
            ) : null,
          )}
          {(["A", "B", "store"] as const).map((lane) => (
            <TxLane
              key={lane}
              x={4}
              y={LANE_Y[lane]}
              w={166}
              label={lane === "store" ? SCENE.store : lane}
              role={lane === "store" ? "store" : "client"}
              chipWidth={30}
              fontSize={7}
            />
          ))}
          {SCENE.clients.map((client) =>
            now >= client.acquiredAt ? (
              <Label
                key={`token-${client.id}`}
                x={Math.max(x(client.acquiredAt), X0 + 6)}
                y={LANE_Y[client.id] - 13}
                size={7.5}
                mono
                weight={650}
              >
                {client.token}
              </Label>
            ) : null,
          )}
          {SCENE.clients.map((client, index) => {
            if (now < client.write.at) return null;
            const tone = writeTone(client.write, overwrites(SCENE, index as 0 | 1));
            const at = x(client.write.at);
            return (
              <g key={`write-${client.id}`}>
                <line
                  x1={at}
                  x2={at}
                  y1={LANE_Y[client.id] + 4}
                  y2={LANE_Y.store - 4}
                  stroke={toneColor(tone)}
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                />
                <rect
                  x={at - 3}
                  y={LANE_Y.store - 4}
                  width={6}
                  height={8}
                  rx={1.5}
                  fill={tone === "on" ? "white" : STATE[tone].soft}
                  stroke={toneColor(tone)}
                  strokeWidth={1}
                />
              </g>
            );
          })}
          {now >= lateWrite.at && !lateWrite.applied ? (
            <Label x={X1} y={LANE_Y.store + 13} anchor="end" size={8} weight={700} tone="block">
              {copy.thumb.refused}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
