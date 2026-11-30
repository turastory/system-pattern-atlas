import { COPY } from "@/entities/pattern/catalog/circuit-breaker/copy";
import {
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";
import {
  bandCell,
  barSegments,
  hopPackets,
  hopTones,
  STATE_TONE,
  SWITCH_STATE,
  type Hop,
} from "@/entities/pattern/catalog/circuit-breaker/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { BandRow, BarStrip } from "@/shared/sim/charts";
import { Diagram, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 36;
const LANES: Record<Hop, readonly Point[]> = {
  request: [
    [43, Y],
    [65, Y],
  ],
  call: [
    [111, Y - 6],
    [132, Y - 6],
  ],
  response: [
    [132, Y + 6],
    [111, Y + 6],
  ],
  reject: curve([80, Y + 18], [80, Y + 34], [24, Y + 34], [24, Y + 17], 10),
};
const SECONDS = THUMBNAIL_SCENARIO.periodMs / 1000;

/**
 * The card loop: the same breaker, stage helpers and copy as the detail simulation, replaying a
 * scripted run (healthy, an outage, recovery) so the breaker opens, tries again and closes.
 */
export function CircuitBreakerThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const state = sim.breaker.getState();
  const failing = THUMBNAIL_SCENARIO.failureRateAt(sim.now) > 0;
  const packets = hopPackets(sim.calls, sim.now);
  const tones = hopTones(packets);
  const buckets = Array.from({ length: SECONDS }, (_, second) => sim.buckets[second] ?? null);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["request", "call", "response", "reject"] as const).map((hop) => (
            <Lane
              key={hop}
              points={LANES[hop]}
              tone={tones[hop]}
              weight={1}
              dashed={hop === "reject"}
            />
          ))}
          <Node
            x={24}
            y={Y}
            w={38}
            h={30}
            radius={6}
            role="client"
            glyph="client"
            glyphScale={0.7}
          />
          <Node
            x={88}
            y={Y}
            w={44}
            h={34}
            radius={6}
            role="gate"
            glyph="breaker"
            switchState={SWITCH_STATE[state]}
            tone={STATE_TONE[state]}
            glyphScale={0.75}
          />
          <Node
            x={152}
            y={Y}
            w={38}
            h={30}
            radius={6}
            role="service"
            glyph="service"
            tone={failing ? "fail" : undefined}
            glyphScale={0.7}
          />
          {packets.map((packet) => (
            <Packet
              key={`${packet.id}-${packet.hop}`}
              points={LANES[packet.hop]}
              t={packet.t}
              tone={packet.tone}
              mark={packet.mark}
              r={2.6}
            />
          ))}
          <ValueLabel x={88} y={10} size={9} value={state} tone={STATE_TONE[state]} />
        </Diagram>
      </div>
      <div className="absolute inset-x-2 bottom-2 grid gap-[2px]">
        <BarStrip
          title={copy.chartTitle}
          max={THUMBNAIL_SCENARIO.params.callsPerSecond}
          height={22}
          gap={2}
          columns={buckets.map((bucket) => (bucket ? { segments: barSegments(bucket) } : null))}
        />
        <BandRow cells={buckets.map(bandCell)} height={2} gap={2} />
      </div>
    </ThumbStage>
  );
}
