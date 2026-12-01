import { COPY } from "@/entities/pattern/catalog/retry/copy";
import {
  HEALTHY,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/retry/simulation";
import {
  attemptsPerRequest,
  featuredRequest,
  lanePackets,
  requestRow,
  stepTones,
} from "@/entities/pattern/catalog/retry/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, LoopMark, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { Deadline, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 40;
const XS = [24, 88, 152] as const;
const NODE_W = 34;
const TO_RETRY: Point[] = [
  [XS[0] + NODE_W / 2 + 1, Y],
  [XS[1] - NODE_W / 2 - 2, Y],
];
const TO_SERVICE: Point[] = [
  [XS[1] + NODE_W / 2 + 1, Y - 4],
  [XS[2] - NODE_W / 2 - 2, Y - 4],
];
const FROM_SERVICE: Point[] = [
  [XS[2] - NODE_W / 2 - 1, Y + 4],
  [XS[1] + NODE_W / 2 + 2, Y + 4],
];
const SCALE: TimeScale = { x: 10, w: 128, maxMs: 1200 };
const ROW_Y = 88;

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * application.yml retry while half of all attempts get 503 from 2 s to 5 s. The row is a request
 * that needed a retry; the value over the service is attempts per request.
 */
export function RetryThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const failing = THUMBNAIL_SCENARIO.faultAt(sim.now) !== HEALTHY;
  const tones = stepTones(sim);
  const view = featuredRequest(sim);
  const row = view ? requestRow(view, sim.now, sim.params.perTryTimeoutMs) : null;
  const perRequest = attemptsPerRequest(sim);
  const failed = view?.result != null && view.result !== "success";
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={TO_RETRY} tone={sim.inFlight.length > 0 ? "on" : "idle"} weight={1.2} />
          <Lane points={TO_SERVICE} tone={tones.attempt} weight={1.2} />
          <Lane points={FROM_SERVICE} tone={tones.reply} weight={1.2} />
          {lanePackets(sim)
            .filter((packet) => packet.lane !== "result")
            .map((packet) => (
              <Packet
                key={packet.key}
                points={
                  packet.lane === "request"
                    ? TO_RETRY
                    : packet.lane === "attempt"
                      ? TO_SERVICE
                      : FROM_SERVICE
                }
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
            <LoopMark x={XS[1]} y={Y} size={14} tone={tones.retry === "idle" ? "on" : "probe"} />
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
          <Label
            x={XS[2]}
            y={13}
            size={11}
            weight={650}
            tone={perRequest !== null && perRequest > 1.05 ? "block" : "on"}
            mono
          >
            {perRequest === null ? "" : `×${perRequest.toFixed(1)}`}
          </Label>
          <Deadline
            scale={SCALE}
            at={sim.params.config.timeoutMs}
            y1={ROW_Y - 12}
            y2={ROW_Y + 12}
          />
          {row && view ? (
            <TimeRow
              scale={SCALE}
              y={ROW_Y}
              h={7}
              spans={row.spans}
              marks={row.marks.filter((mark) => mark.shape !== "due")}
              {...(view.endedAt === null
                ? {}
                : { end: failed && view.result ? copy.stop[view.result] : "200" })}
              endTone={failed ? "fail" : "on"}
              endSize={9}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
