import { COPY } from "@/entities/pattern/catalog/timeout/copy";
import {
  HEALTHY,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/timeout/simulation";
import {
  featuredRequest,
  lanePackets,
  perTryMs,
  requestRow,
  stepTones,
} from "@/entities/pattern/catalog/timeout/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, LoopMark, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { ClockGlyph, Deadline, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 30;
const XS = [24, 88, 152] as const;
const NODE_W = 34;
const TO_ENVOY: Point[] = [
  [XS[0] + NODE_W / 2 + 1, Y],
  [XS[1] - NODE_W / 2 - 2, Y],
];
const TO_SERVICE: Point[] = [
  [XS[1] + NODE_W / 2 + 1, Y],
  [XS[2] - NODE_W / 2 - 2, Y],
];
const SCALE: TimeScale = { x: 10, w: 128, maxMs: 1000 };
const ROW_Y = 80;

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * envoy.yaml budget while the service stops answering from 2 s to 5.5 s. The row is the oldest
 * request in flight: it is cut at per_try_timeout, retried, and ends with 504 at timeout.
 */
export function TimeoutThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const failing = THUMBNAIL_SCENARIO.faultAt(sim.now) !== HEALTHY;
  const tones = stepTones(sim);
  const { timeoutMs } = sim.params.config;
  const view = featuredRequest(sim);
  const row = view ? requestRow(view, sim.now, perTryMs(sim)) : null;
  const longest = view ? (view.endedAt ?? sim.now) - view.startedAt : 0;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={TO_ENVOY} tone={sim.inFlight.length > 0 ? "on" : "idle"} weight={1.2} />
          <Lane
            points={TO_SERVICE}
            tone={tones.reply === "block" ? "block" : tones.connect === "idle" ? "idle" : "on"}
            weight={1.2}
          />
          {lanePackets(sim)
            .filter((packet) => packet.lane === "request" || packet.lane === "connect")
            .map((packet) => (
              <Packet
                key={packet.key}
                points={packet.lane === "request" ? TO_ENVOY : TO_SERVICE}
                t={packet.t}
                tone={packet.tone}
                r={2}
              />
            ))}
          <Node
            x={XS[0]}
            y={Y}
            w={NODE_W}
            h={30}
            radius={6}
            role="client"
            glyph="client"
            glyphScale={0.7}
          />
          <Node x={XS[1]} y={Y} w={NODE_W} h={30} radius={6} role="gate">
            <ClockGlyph
              x={XS[1]}
              y={Y - 1}
              scale={0.7}
              share={longest / timeoutMs}
              tone={tones.reply === "block" ? "block" : "on"}
            />
          </Node>
          <Node
            x={XS[2]}
            y={Y}
            w={NODE_W}
            h={30}
            radius={6}
            role="service"
            glyph="service"
            tone={failing ? "fail" : undefined}
            glyphScale={0.7}
          />
          <LoopMark x={XS[1] + 12} y={Y - 20} size={8} tone={tones.retry} />
          <Deadline scale={SCALE} at={timeoutMs} y1={ROW_Y - 14} y2={ROW_Y + 14} />
          {row && view ? (
            <TimeRow
              scale={SCALE}
              y={ROW_Y}
              h={7}
              spans={row.spans}
              marks={row.marks.filter((mark) => mark.shape !== "due")}
              {...(view.status === null ? {} : { end: String(view.status) })}
              endTone={view.status === 200 ? "on" : "fail"}
              endSize={10}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
