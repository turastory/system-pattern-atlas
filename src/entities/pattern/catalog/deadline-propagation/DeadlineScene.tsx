import { COPY } from "@/entities/pattern/catalog/deadline-propagation/copy";
import { hopView, packets, RECENT_MS } from "@/entities/pattern/catalog/deadline-propagation/stage";
import {
  replayScene,
  type DeadlineScene as Scene,
} from "@/entities/pattern/catalog/deadline-propagation/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { ClockGlyph } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 204;
const Y = 56;
const XS = [36, 128, 220, 312] as const;
const W = 54;
const H = 40;
const QUEUE_CELLS = 10;
const QUEUE = { x: 160, w: 104 } as const;
const WORKERS = { x: 276, w: 66 } as const;
const CELLS_Y = 112;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

const lane = (hop: number): Point[] => [
  [XS[hop]! + W / 2 + 2, Y],
  [XS[hop + 1]! - W / 2 - 3, Y],
];

/**
 * One fixed run of the deadline model, looping like a card thumbnail with no controls: the
 * client, A, B and C in a row with the deadline value each lane carries, C's queue and workers
 * under it (red when the client already gave up), and the worker time C spent on abandoned
 * requests. The caption names what the chain is doing; the counts appear once the run ends.
 */
export function DeadlineScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const { sim, tracer } = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const slow = scene.slowFactor > 1 && sim.now >= scene.slowFromMs && sim.now < scene.slowToMs;
  const c = hopView(sim, 2);
  const { propagate, header, clockSkewMs } = sim.params;
  const wasted = sim.hopCounters[2]!.wastedMs;

  /** The value the newest request on each forward lane carries. */
  const laneHeader = (hop: number): string | null => {
    const call = sim.moving
      .filter((moving) => moving.stage === "transit" && moving.hop === hop)
      .sort((a, b) => b.id - a.id)[0];
    if (!call?.header) return null;
    return header === "absolute" ? `${(Number(call.header) / 1000).toFixed(2)}s` : call.header;
  };

  const caption =
    c.wasting > 0
      ? copy.status.wasting
      : sim.now - tracer.lastDropAt < RECENT_MS
        ? copy.steps.drop
        : sim.now - tracer.lastCancelAt < RECENT_MS
          ? copy.steps.stop
          : slow
            ? copy.status.slow(scene.slowFactor)
            : copy.story.healthy;
  const { client } = sim;
  const outcome = [
    copy.success(client.success),
    copy.timedOut(client.timedOut),
    ...(client.lateReplies > 0 ? [copy.late(client.lateReplies)] : []),
  ].join(", ");
  const outcomeTone: Tone = client.success === 0 || wasted > 0 ? "fail" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={WIDTH / 2} y={12} size={10} tone={propagate ? "on" : "idle"}>
        {copy.story.sends[propagate ? header : "none"]}
      </Label>
      {[0, 1, 2].map((hop) => (
        <Lane key={hop} points={lane(hop)} tone="on" weight={1.4} arrow={false} />
      ))}
      {packets(sim)
        .filter((packet) => !packet.back)
        .map((packet) => (
          <Packet
            key={packet.key}
            points={lane(packet.lane)}
            t={packet.t}
            tone={packet.stale ? "fail" : "on"}
            r={3}
          />
        ))}
      {propagate
        ? [0, 1, 2].map((hop) => {
            const value = laneHeader(hop);
            return value ? (
              <Label
                key={hop}
                x={(XS[hop]! + XS[hop + 1]!) / 2}
                y={Y - 11}
                size={9}
                tone="probe"
                mono
              >
                {value}
              </Label>
            ) : null;
          })
        : null}
      <Node
        x={XS[0]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.7}
        label={copy.client}
        fontSize={10}
      />
      {(["A", "B", "C"] as const).map((name, index) => (
        <Node
          key={name}
          x={XS[index + 1]!}
          y={Y}
          w={W}
          h={H}
          radius={8}
          role="service"
          {...(propagate ? {} : { glyph: "service" as const })}
          glyphScale={0.7}
          label={copy.hop(name)}
          fontSize={10}
          tone={index === 2 && slow ? "fail" : undefined}
        >
          {propagate ? <ClockGlyph x={XS[index + 1]!} y={Y - 7} scale={0.7} /> : null}
        </Node>
      ))}
      {clockSkewMs !== 0 ? (
        <Label x={XS[3]} y={Y + H / 2 + 12} size={10} tone="block" mono>
          {copy.story.clock(clockSkewMs)}
        </Label>
      ) : null}

      <Label x={10} y={Y + H / 2 + 26} size={10} anchor="start" tone="on">
        {copy.success(client.success)}
      </Label>
      <Label
        x={10}
        y={Y + H / 2 + 40}
        size={10}
        anchor="start"
        tone={client.timedOut > 0 ? "fail" : "idle"}
      >
        {copy.timedOut(client.timedOut)}
      </Label>
      <Label
        x={10}
        y={Y + H / 2 + 54}
        size={10}
        anchor="start"
        tone={client.lateReplies > 0 ? "fail" : "idle"}
      >
        {copy.late(client.lateReplies)}
      </Label>

      <Label x={QUEUE.x + QUEUE.w / 2} y={CELLS_Y - 9} size={10}>
        {copy.queued(c.queued)}
      </Label>
      <Cells
        x={QUEUE.x}
        y={CELLS_Y}
        w={QUEUE.w}
        h={10}
        slots={QUEUE_CELLS}
        tones={Array.from({ length: QUEUE_CELLS }, (_, index) => {
          const fromHead = QUEUE_CELLS - 1 - index;
          if (fromHead >= c.queued) return "idle";
          return fromHead < c.queuedStale ? "fail" : "on";
        })}
        gap={2}
      />
      <Label x={WORKERS.x + WORKERS.w / 2} y={CELLS_Y - 9} size={10}>
        {copy.story.workers}
      </Label>
      <Cells
        x={WORKERS.x}
        y={CELLS_Y}
        w={WORKERS.w}
        h={10}
        slots={sim.params.hops[2].workers}
        tones={c.workers}
        gap={2}
      />

      <Label x={10} y={152} size={11} anchor="start">
        {copy.story.wastedShort}
      </Label>
      <Label
        x={WIDTH - 10}
        y={152}
        size={12}
        weight={700}
        anchor="end"
        tone={wasted > 0 ? "fail" : "on"}
        mono
      >
        {copy.story.seconds(wasted)}
      </Label>

      {ended ? (
        <Label x={WIDTH - 10} y={188} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={188} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
