import { COPY } from "@/entities/pattern/catalog/exponential-backoff/copy";
import {
  attemptsPerSecond,
  clientRow,
  formatMs,
  lanePackets,
  stepTones,
} from "@/entities/pattern/catalog/exponential-backoff/stage";
import {
  NO_CAP_MS,
  replayScene,
  type BackoffScene as Scene,
} from "@/entities/pattern/catalog/exponential-backoff/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { TimeBand } from "@/shared/sim/steps";
import { TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const Y = 42;
const XS = [64, 288] as const;
const W = 80;
const H = 46;
const ATTEMPT: Point[] = [
  [XS[0] + W / 2 + 2, Y - 6],
  [XS[1] - W / 2 - 3, Y - 6],
];
const REPLY: Point[] = [
  [XS[1] - W / 2 - 2, Y + 6],
  [XS[0] + W / 2 + 3, Y + 6],
];
const ROW_TOP = 106;
const ROW_GAP = 11;
const AXIS_Y = 198;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the backoff model, looping like a card thumbnail with no controls: the
 * clients and the service on top with the attempts per second between them, the policy, and
 * every client's attempts on one time axis over the outage. The caption names what is going on;
 * the counts appear once the run ends.
 */
export function BackoffScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const sim = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const down = sim.now >= scene.downFromMs && sim.now < scene.downToMs;
  const recovered = sim.now >= scene.downToMs;
  const tones = stepTones(sim);
  const { policy } = sim.params;
  const scale: TimeScale = { x: 20, w: 312, maxMs: scene.runMs };
  const ticks = Array.from({ length: Math.floor(scene.runMs / 1000) + 1 }, (_, i) => i * 1000);
  const rows = sim.clients.length;
  const cap =
    policy.maxBackoffMs >= NO_CAP_MS
      ? copy.story.noCap
      : `maxBackoff ${formatMs(policy.maxBackoffMs)}`;
  const policyLine = `×${policy.backoffMultiplier}, ${cap}, maxAttempts ${policy.maxAttempts}`;
  const longestRecoveryWait = Math.max(0, ...sim.recoveryWaitsMs);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={ATTEMPT} tone={tones.retry !== "idle" ? "probe" : tones.attempt} weight={1.4} />
      <Lane points={REPLY} tone={tones.reply} weight={1.4} />
      {lanePackets(sim).map((packet) => (
        <Packet
          key={packet.key}
          points={packet.lane === "attempt" ? ATTEMPT : REPLY}
          t={packet.t}
          tone={packet.tone}
          r={3.5}
          {...(packet.mark ? { mark: packet.mark } : {})}
        />
      ))}
      <Node
        x={XS[0]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="client"
        glyph="users"
        glyphScale={0.8}
        label={copy.clients(rows)}
        fontSize={11}
      />
      <Node
        x={XS[1]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.8}
        label={copy.service}
        fontSize={11}
        tone={down ? "fail" : undefined}
      />
      <Label
        x={(XS[0] + XS[1]) / 2}
        y={Y - 22}
        size={11}
        weight={650}
        tone={down ? "fail" : "on"}
        mono
      >
        {copy.story.rate(attemptsPerSecond(sim))}
      </Label>
      <Label x={WIDTH / 2} y={Y + H / 2 + 18} size={10} mono>
        {policyLine}
      </Label>

      <TimeBand
        scale={scale}
        from={scene.downFromMs}
        to={Math.min(scene.downToMs, sim.now)}
        y1={ROW_TOP - 8}
        y2={ROW_TOP + (rows - 1) * ROW_GAP + 8}
      />
      {sim.clients.map((client, index) => {
        const row = clientRow(sim, client.id, 0);
        return (
          <TimeRow
            key={client.id}
            scale={scale}
            y={ROW_TOP + index * ROW_GAP}
            h={6}
            spans={row.spans}
            marks={row.marks}
          />
        );
      })}
      <TimeAxis scale={scale} y={AXIS_Y} ticks={ticks} size={10} />

      {ended ? (
        <>
          <Label
            x={WIDTH - 10}
            y={226}
            anchor="end"
            size={12}
            weight={700}
            tone={sim.counters.failed > 0 ? "fail" : "on"}
          >
            {copy.story.outcome(sim.counters.attemptsWhileDown, sim.counters.failed)}
          </Label>
          {scene.showRecovery ? (
            <Label
              x={WIDTH - 10}
              y={242}
              anchor="end"
              size={11}
              weight={600}
              tone={longestRecoveryWait > 1000 ? "block" : "on"}
            >
              {copy.story.recoveryWait(formatMs(longestRecoveryWait))}
            </Label>
          ) : null}
        </>
      ) : down ? (
        <Label x={WIDTH - 10} y={226} anchor="end" size={11} tone="fail">
          {copy.status.down}
        </Label>
      ) : recovered && sim.waiting > 0 ? (
        <Label x={WIDTH - 10} y={226} anchor="end" size={11} tone="probe">
          {copy.story.stillWaiting(sim.waiting)}
        </Label>
      ) : null}
    </Diagram>
  );
}
