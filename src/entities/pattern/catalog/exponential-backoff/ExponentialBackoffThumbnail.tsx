import { COPY } from "@/entities/pattern/catalog/exponential-backoff/copy";
import {
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/exponential-backoff/simulation";
import {
  attemptsPerSecond,
  clientRow,
  lanePackets,
  stepTones,
} from "@/entities/pattern/catalog/exponential-backoff/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { TimeBand } from "@/shared/sim/steps";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 34;
const XS = [26, 150] as const;
const NODE_W = 36;
const ATTEMPT: Point[] = [
  [XS[0] + NODE_W / 2 + 2, Y - 4],
  [XS[1] - NODE_W / 2 - 2, Y - 4],
];
const REPLY: Point[] = [
  [XS[1] - NODE_W / 2 - 2, Y + 4],
  [XS[0] + NODE_W / 2 + 2, Y + 4],
];
/** Rows show the last 2.4 s of four of the eight clients. */
const WINDOW_MS = 2400;
const SCALE: TimeScale = { x: 8, w: 160, maxMs: WINDOW_MS };
const ROWS = [0, 2, 4, 6] as const;
const ROW_Y = (index: number) => 66 + index * 11;

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying
 * service-config.json while the service is down from 1 s to 2.2 s. Four clients' rows show the
 * gaps between retries growing; the value over the service is attempts in the last second.
 */
export function ExponentialBackoffThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const down = THUMBNAIL_SCENARIO.downAt(sim.now);
  const tones = stepTones(sim);
  const windowStart = sim.now - WINDOW_MS;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={ATTEMPT}
            tone={tones.retry !== "idle" ? "probe" : tones.attempt}
            weight={1.2}
          />
          <Lane points={REPLY} tone={tones.reply} weight={1.2} />
          {lanePackets(sim).map((packet) => (
            <Packet
              key={packet.key}
              points={packet.lane === "attempt" ? ATTEMPT : REPLY}
              t={packet.t}
              tone={packet.tone}
              r={2}
            />
          ))}
          <Node
            x={XS[0]}
            y={Y}
            w={NODE_W}
            h={28}
            radius={6}
            role="client"
            glyph="users"
            glyphScale={0.7}
          />
          <Node
            x={XS[1]}
            y={Y}
            w={NODE_W}
            h={28}
            radius={6}
            role="service"
            glyph="service"
            tone={down ? "fail" : undefined}
            glyphScale={0.7}
          />
          <Label
            x={(XS[0] + XS[1]) / 2}
            y={13}
            size={11}
            weight={650}
            tone={down ? "fail" : "on"}
            mono
          >
            {`${attemptsPerSecond(sim)}/s`}
          </Label>
          <TimeBand
            scale={SCALE}
            from={1000 - windowStart}
            to={Math.min(2200, sim.now) - windowStart}
            y1={58}
            y2={106}
          />
          {ROWS.map((clientId, index) => {
            const row = clientRow(sim, clientId, windowStart);
            return (
              <TimeRow
                key={clientId}
                scale={SCALE}
                y={ROW_Y(index)}
                h={5}
                spans={row.spans}
                marks={row.marks.filter((mark) => mark.shape !== "due")}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
