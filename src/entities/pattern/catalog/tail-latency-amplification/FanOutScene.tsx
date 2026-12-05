import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/tail-latency-amplification/copy";
import {
  frameAt,
  isSlowRequest,
  percentile,
  predictedShare,
  simulate,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";
import {
  barTone,
  HOLD_MS,
  leafFill,
  leafPosition,
  leafState,
} from "@/entities/pattern/catalog/tail-latency-amplification/stage";
import type { FanOutScene as Scene } from "@/entities/pattern/catalog/tail-latency-amplification/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const ROOT = { x: 50, y: 74, w: 66, h: 40 } as const;
const GRID_CENTER = { x: 262, y: 80 } as const;
const PITCH = 10.5;
const STRIP = { x: 22, w: 310, base: 212, h: 46 } as const;
const MAX_MS = 420;

/**
 * One fixed run of the fan-out model, looping with no controls: the root on the left sends each
 * user request to every leaf in the grid on the right. Leaves turn dark as they answer, amber
 * while a slow call is pending, blue when a hedged copy covers them, red while on probation and
 * pale when the request did not wait for them. Under it each finished request is a bar as tall as
 * its latency, amber when it waited on a slow call.
 */
export function FanOutScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(scene.params, scene.seed), [scene]);
  const time = useLoopTime(run.endMs + HOLD_MS, run.endMs);
  const ended = time >= run.endMs;
  const { current, elapsed, finished } = frameAt(run, Math.min(time, run.endMs));
  const { params } = run;
  const one = params.leaves === 1;
  const states = current
    ? current.calls.map((call) => leafState(call, current, elapsed, params.hedgeAfterMs))
    : [];
  const inFlight = current !== undefined && elapsed < current.latencyMs;
  const slowDone = finished.filter(isSlowRequest).length;
  const caption =
    current && current.probation.length > 0
      ? copy.probation(current.probation[0] ?? 0)
      : states.includes("hedging")
        ? copy.hedging
        : params.need !== null
          ? copy.enough(params.need)
          : inFlight && states.includes("late")
            ? copy.waitingSlow
            : copy.gathering;
  const barW = STRIP.w / params.requests;
  const barH = (ms: number) => Math.max(1.5, (Math.min(ms, MAX_MS) / MAX_MS) * STRIP.h);
  const gridLeft = GRID_CENTER.x - (one ? 8 : 5 * PITCH);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane
        points={[
          [ROOT.x + ROOT.w / 2 + 2, ROOT.y],
          [gridLeft - 6, GRID_CENTER.y],
        ]}
        tone={inFlight ? "on" : "idle"}
        weight={1.3}
      />
      <Node
        x={ROOT.x}
        y={ROOT.y}
        w={ROOT.w}
        h={ROOT.h}
        radius={8}
        role="service"
        label={copy.root}
        fontSize={10.5}
      />
      <Label x={ROOT.x} y={ROOT.y + ROOT.h / 2 + 13} size={9.5} mono tone="on">
        {copy.predicted(Math.round(predictedShare(params) * 100))}
      </Label>
      <Label x={ROOT.x} y={ROOT.y + ROOT.h / 2 + 27} size={9.5} mono tone="on">
        {copy.slowCount(slowDone, finished.length)}
      </Label>
      <Label x={GRID_CENTER.x} y={14} size={10}>
        {copy.leaves(params.leaves)}
      </Label>
      {states.map((state, index) => {
        const { x, y } = leafPosition(index, params.leaves, 10, PITCH);
        return (
          <circle
            key={index}
            cx={GRID_CENTER.x + x}
            cy={GRID_CENTER.y + y}
            r={one ? 8 : 3.6}
            fill={leafFill(state)}
          />
        );
      })}

      <Label x={STRIP.x} y={STRIP.base - STRIP.h - 9} anchor="start" size={10}>
        {copy.latency}
      </Label>
      <path d={`M${STRIP.x} ${STRIP.base + 0.5}H${STRIP.x + STRIP.w}`} stroke={GRID} />
      {finished.map((request) => {
        const h = barH(request.latencyMs);
        return (
          <rect
            key={request.id}
            x={STRIP.x + request.id * barW + 1}
            y={STRIP.base - h}
            width={Math.max(2, barW - 3)}
            height={h}
            rx={1}
            fill={toneColor(barTone(isSlowRequest(request)))}
          />
        );
      })}

      {ended ? (
        <Label x={WIDTH - 10} y={HEIGHT - 9} anchor="end" size={12} weight={700} tone="on">
          {copy.outcome(slowDone, run.requests.length, percentile(run, 0.5))}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 9} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
