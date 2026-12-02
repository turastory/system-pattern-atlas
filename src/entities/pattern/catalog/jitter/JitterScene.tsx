import { COPY } from "@/entities/pattern/catalog/jitter/copy";
import type { SimulationParams } from "@/entities/pattern/catalog/jitter/simulation";
import {
  formatMs,
  lanePackets,
  packetRadius,
  rejecting,
  retryBins,
  runState,
} from "@/entities/pattern/catalog/jitter/stage";
import { storyRuns } from "@/entities/pattern/catalog/jitter/story";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK } from "@/shared/sim/palette";
import { TimeAxis, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 236;
const Y = 42;
const XS = [64, 288] as const;
const W = 80;
const H = 46;
const OUT: Point[] = [
  [XS[0] + W / 2 + 2, Y - 7],
  [XS[1] - W / 2 - 3, Y - 7],
];
const BACK: Point[] = [
  [XS[1] - W / 2 - 2, Y + 7],
  [XS[0] + W / 2 + 3, Y + 7],
];
const SCALE: TimeScale = { x: 20, w: 312, maxMs: 1 };
const BASE_Y = 180;
const BAR_H = 70;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the jitter model, looping like a card thumbnail with no controls: 100
 * clients and the server on top, and the retries reaching the server over time below, on an
 * axis and bar height every chapter shares. The outcome appears once every client got in.
 */
export function JitterScene({ scene }: { readonly scene: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { traces, axis, peak } = storyRuns();
  const trace = traces.get(scene);
  const time = useLoopTime(axis.maxMs + HOLD_MS, axis.maxMs);
  if (!trace) return null;
  const now = Math.min(time, axis.maxMs);
  const scale: TimeScale = { ...SCALE, maxMs: axis.maxMs };
  const state = runState(trace, now);
  const doneX = trace.completedAt === null ? null : timeX(scale, trace.completedAt);
  const busy = rejecting(trace, now);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.kindName[scene.kind]}>
      <Lane points={OUT} tone={state.done ? "idle" : "on"} weight={1.4} />
      <Lane points={BACK} tone={busy ? "fail" : "idle"} weight={1.4} />
      {lanePackets(trace, now).map((packet) => (
        <Packet
          key={packet.key}
          points={packet.lane === "out" ? OUT : BACK}
          t={packet.t}
          tone={packet.tone}
          r={packetRadius(packet.count, 2.5, 9)}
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
        label={copy.clients(scene.clients)}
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
        label={copy.server(scene.capacityPerSecond)}
        fontSize={11}
        tone={busy ? "fail" : undefined}
      />
      <Label
        x={XS[0] - W / 2}
        y={Y + H / 2 + 14}
        anchor="start"
        size={11}
        tone={state.done ? "on" : "idle"}
      >
        {state.done && trace.completedAt !== null
          ? copy.allDone(formatMs(trace.completedAt))
          : copy.left(state.remaining)}
      </Label>
      <Label x={XS[1] + W / 2} y={Y + H / 2 + 14} anchor="end" size={11}>
        {copy.story.attempts(state.attempts)}
      </Label>

      <Label x={SCALE.x} y={BASE_Y - BAR_H - 8} anchor="start" size={10}>
        {copy.binsTitle(formatMs(axis.binMs))}
      </Label>
      <TimeBins
        scale={scale}
        binMs={axis.binMs}
        bins={retryBins(trace, now, axis.binMs, axis.maxMs)}
        y={BASE_Y}
        h={BAR_H}
        max={peak}
        gap={0.12}
      />
      {state.done && doneX !== null ? (
        <path
          d={`M${doneX} ${BASE_Y - BAR_H + 6}V${BASE_Y}`}
          stroke={INK}
          strokeWidth={1}
          strokeDasharray="3 2"
        />
      ) : null}
      <TimeAxis scale={scale} y={BASE_Y} ticks={axis.ticks} size={10} />

      {time >= axis.maxMs && trace.completedAt !== null ? (
        <Label x={WIDTH - 10} y={224} anchor="end" size={12} weight={700} tone="on">
          {copy.story.outcome(state.attempts, formatMs(trace.completedAt))}
        </Label>
      ) : null}
    </Diagram>
  );
}
