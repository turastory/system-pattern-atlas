import type { Algorithm } from "@/entities/pattern/catalog/sliding-window/simulation";
import type { SlidingWindowSimulation } from "@/entities/pattern/catalog/sliding-window/simulation";
import { boundaries, countedSpans, full } from "@/entities/pattern/catalog/sliding-window/stage";
import { Packet } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { TimeBand } from "@/shared/sim/steps";
import type { TimeScale } from "@/shared/sim/timeline";
import { timeX } from "@/shared/sim/timeline";

/**
 * One limiter on a time axis, shared by the scenes and the thumbnail: the span it counts now
 * shaded (amber while it has no room), dashed window boundaries, and every request so far as a
 * dot, passed on top and 429 in amber below.
 */
export function WindowRow({
  sim,
  algorithm,
  scale,
  cy,
  half,
  r,
}: {
  readonly sim: SlidingWindowSimulation;
  readonly algorithm: Algorithm;
  readonly scale: TimeScale;
  readonly cy: number;
  /** Half the row's height. */
  readonly half: number;
  /** Dot radius. */
  readonly r: number;
}) {
  const blocked = full(sim, algorithm);
  return (
    <g>
      {countedSpans(sim, algorithm).map((span) => (
        <TimeBand
          key={span.from}
          scale={scale}
          from={span.from}
          to={Math.max(span.to, span.from + 1)}
          y1={cy - half}
          y2={cy + half}
          tone={blocked ? "block" : "on"}
          opacity={(blocked ? 0.16 : 0.09) * Math.max(0.15, span.weight)}
        />
      ))}
      {boundaries(sim.params.window.windowMs, scale.maxMs).map((t) => {
        const x = timeX(scale, t);
        return (
          <path
            key={t}
            d={`M${x} ${cy - half - 2}V${cy + half + 2}`}
            stroke={WIRE}
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
        );
      })}
      {sim.arrivals.map((arrival) => {
        const x = timeX(scale, arrival.at);
        const passed = arrival.allowed[algorithm];
        const y = passed ? cy - half * 0.38 : cy + half * 0.45;
        return (
          <Packet
            key={arrival.id}
            points={[
              [x, y],
              [x, y],
            ]}
            t={0}
            r={r}
            {...(passed ? {} : { tone: "block" as const })}
          />
        );
      })}
    </g>
  );
}
