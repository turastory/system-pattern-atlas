import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/circuit-breaker/copy";
import type { Call } from "@/entities/pattern/catalog/circuit-breaker/simulation";
import {
  hopPackets,
  hopTones,
  STATE_TONE,
  SWITCH_STATE,
  type Hop,
} from "@/entities/pattern/catalog/circuit-breaker/stage";
import {
  failureRateAt,
  SceneReplay,
  type BreakerScene,
} from "@/entities/pattern/catalog/circuit-breaker/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import { FAINT, GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const Y = 64;
const XS = [46, 176, 306] as const;
const W = { side: 68, gate: 80 } as const;
const H = { side: 48, gate: 56 } as const;
const LANES: Record<Hop, readonly Point[]> = {
  request: [
    [XS[0] + W.side / 2 + 2, Y],
    [XS[1] - W.gate / 2 - 3, Y],
  ],
  call: [
    [XS[1] + W.gate / 2 + 2, Y - 10],
    [XS[2] - W.side / 2 - 3, Y - 10],
  ],
  response: [
    [XS[2] - W.side / 2 - 2, Y + 10],
    [XS[1] + W.gate / 2 + 3, Y + 10],
  ],
  reject: curve([150, Y + H.gate / 2 + 2], [150, Y + 60], [XS[0], Y + 60], [XS[0], Y + 27], 14),
};
const WINDOW = { x: 186, y: Y + H.gate / 2 + 10, w: 76, h: 9 } as const;
/** The call strip: one cell per call on the run's time axis, the breaker state under it. */
const STRIP = { x: 20, w: 312, y: 158, h: 12 } as const;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

function callTone(call: Call): Tone {
  if (call.outcome === "rejected") return "block";
  if (call.outcome === "failure") return "fail";
  return call.trial ? "probe" : "on";
}

/**
 * One fixed run of the circuit breaker model, looping like a card thumbnail with no controls:
 * client, breaker and service on top with the calls moving between them (rejected calls go
 * straight back), the breaker's window of recent results under it, and every call of the run on
 * a time strip with the breaker's state under it. The caption names the breaker's state; the
 * counts appear once the run ends.
 */
export function CircuitBreakerScene({ scene }: { readonly scene: BreakerScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [replay] = useState(() => new SceneReplay(scene));
  replay.at(time);
  const { sim } = replay;
  const ended = time >= scene.runMs;
  const state = sim.breaker.getState();
  const failing = failureRateAt(scene, sim.now) > 0;
  const packets = hopPackets(sim.calls, sim.now);
  const tones = hopTones(packets);
  const { config } = scene.params;
  const halfOpen = state === "HALF_OPEN";
  const windowSlots = halfOpen
    ? config.permittedNumberOfCallsInHalfOpenState
    : config.slidingWindowSize;
  const outcomes = sim.breaker.getOutcomes();
  const slotX = (ms: number) => STRIP.x + (ms / scene.runMs) * STRIP.w;
  const cellW = Math.max(2, (STRIP.w * 1000) / scene.params.callsPerSecond / scene.runMs - 2);
  const counts = replay.counts();

  const caption = !scene.breaker
    ? copy.story.allThrough
    : state === "OPEN"
      ? copy.story.open(
          (
            Math.max(0, config.waitDurationInOpenStateMs - (sim.now - (sim.openedAt() ?? 0))) / 1000
          ).toFixed(1),
        )
      : halfOpen
        ? copy.story.halfOpen(sim.trialsSent(), config.permittedNumberOfCallsInHalfOpenState)
        : copy.story.closed;

  // State spans for the band under the strip.
  const spans: { from: number; to: number; tone: Tone }[] = [];
  const transitions = sim.transitions;
  transitions.forEach((transition, index) => {
    if (transition.to === "CLOSED") return;
    const to = transitions[index + 1]?.at ?? sim.now;
    spans.push({ from: transition.at, to, tone: STATE_TONE[transition.to] });
  });

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {(["request", "call", "response", "reject"] as const).map((hop) =>
        hop === "reject" && !scene.breaker ? null : (
          <Lane
            key={hop}
            points={LANES[hop]}
            tone={tones[hop]}
            weight={1.4}
            dashed={hop === "reject"}
          />
        ),
      )}
      <Node
        x={XS[0]}
        y={Y}
        w={W.side}
        h={H.side}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.client}
        fontSize={10.5}
      />
      {scene.breaker ? (
        <Node
          x={XS[1]}
          y={Y}
          w={W.gate}
          h={H.gate}
          radius={8}
          role="gate"
          glyph="breaker"
          switchState={SWITCH_STATE[state]}
          tone={STATE_TONE[state]}
          glyphScale={0.9}
          label={copy.breaker}
          fontSize={10.5}
        />
      ) : (
        <Node
          x={XS[1]}
          y={Y}
          w={W.gate}
          h={H.gate}
          radius={8}
          role="gate"
          label={copy.story.noBreaker}
          fontSize={10.5}
        />
      )}
      <Node
        x={XS[2]}
        y={Y}
        w={W.side}
        h={H.side}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.8}
        label={copy.service}
        fontSize={10.5}
        tone={failing ? "fail" : undefined}
      />
      {packets.map((packet) => (
        <Packet
          key={`${packet.id}-${packet.hop}`}
          points={LANES[packet.hop]}
          t={packet.t}
          tone={packet.tone}
          mark={packet.mark}
          r={4}
        />
      ))}
      {scene.breaker ? (
        <Label
          x={XS[1]}
          y={Y - H.gate / 2 - 11}
          size={12}
          weight={700}
          mono
          tone={STATE_TONE[state]}
        >
          {state}
        </Label>
      ) : null}
      <Label x={XS[2]} y={Y + H.side / 2 + 12} size={10.5} tone={failing ? "fail" : "idle"}>
        {failing ? copy.failing(Math.round(failureRateAt(scene, sim.now) * 100)) : copy.healthy}
      </Label>

      {scene.breaker ? (
        <g>
          <Cells
            x={WINDOW.x}
            y={WINDOW.y}
            w={WINDOW.w}
            h={WINDOW.h}
            slots={windowSlots}
            tones={outcomes.map((failed) => (failed ? "fail" : halfOpen ? "probe" : "on"))}
            dashed={state === "OPEN"}
          />
          <Label x={WINDOW.x + WINDOW.w / 2} y={WINDOW.y + 22} size={10} mono>
            {state === "OPEN"
              ? copy.notRecording
              : copy.story.rate(sim.breaker.getFailureRate(), config.failureRateThreshold)}
          </Label>
        </g>
      ) : null}

      <Label x={STRIP.x} y={STRIP.y - 10} anchor="start" size={10}>
        {copy.story.calls}
      </Label>
      <path
        d={`M${STRIP.x} ${STRIP.y + STRIP.h + 3.5}H${STRIP.x + STRIP.w}`}
        stroke={GRID}
        strokeWidth={3}
      />
      {spans.map((span) => (
        <path
          key={span.from}
          d={`M${slotX(span.from)} ${STRIP.y + STRIP.h + 3.5}H${slotX(span.to)}`}
          stroke={toneColor(span.tone)}
          strokeWidth={3}
        />
      ))}
      {replay.history.map((call) => {
        const tone = callTone(call);
        return (
          <rect
            key={call.id}
            x={slotX(call.at)}
            y={STRIP.y}
            width={cellW}
            height={STRIP.h}
            rx={1.5}
            fill={tone === "on" ? FAINT : toneColor(tone)}
          />
        );
      })}
      {Array.from({ length: Math.floor(scene.runMs / 1000) + 1 }, (_, second) => (
        <Label key={second} x={slotX(second * 1000)} y={STRIP.y + STRIP.h + 16} size={9} mono>
          {`${second}s`}
        </Label>
      ))}

      {ended ? (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={12} weight={700} tone="on">
          {copy.story.outcome(counts.reached, counts.failed, counts.rejected, counts.opened)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
