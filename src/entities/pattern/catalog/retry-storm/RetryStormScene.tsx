import { COPY } from "@/entities/pattern/catalog/retry-storm/copy";
import { BUCKET_MS, QUEUE_LIMIT } from "@/entities/pattern/catalog/retry-storm/simulation";
import {
  hopDots,
  hopRates,
  hopTone,
  perSecond,
  phase,
} from "@/entities/pattern/catalog/retry-storm/stage";
import {
  INCIDENT,
  replayScene,
  type StormScene,
} from "@/entities/pattern/catalog/retry-storm/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, loadWeight, LoopMark, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const Y = 60;
const XS = [36, 128, 220, 312] as const;
const NODE = { w: 58, h: 40 } as const;
const LANES = XS.slice(0, -1).map((x, index): Point[] => [
  [x + NODE.w / 2 + 2, Y],
  [(XS[index + 1] ?? x) - NODE.w / 2 - 3, Y],
]);
/** Backend attempts per second over the run: one point per 500 ms bucket. */
const CHART = { x: 34, w: 306, top: 132, bottom: 194, max: 800 } as const;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the retry storm model, looping like a card thumbnail with no controls: users,
 * the two services and the backend with each hop's attempts per second (amber once a hop
 * carries more than the users send), and the backend's attempts per second against its capacity
 * over the run, the outage shaded. The caption names the phase; the ending says whether the
 * backend recovered and how much work was wasted.
 */
export function RetryStormScene({ scene }: { readonly scene: StormScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const sim = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const rates = hopRates(sim);
  const users = rates[0] ?? 0;
  const factor = sim.amplification();
  const capacityNow = sim.params.capacityPerSecond * sim.capacityFactorAt(sim.now);
  const overloaded = (rates.at(-1) ?? 0) > capacityNow;
  const runPhase = phase(sim);

  const x = (ms: number) => CHART.x + (ms / scene.runMs) * CHART.w;
  const y = (rate: number) =>
    CHART.bottom - (Math.min(rate, CHART.max) / CHART.max) * (CHART.bottom - CHART.top);
  const finished = sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now + 1e-9);
  const line = (value: (index: number) => number) =>
    finished
      .map(
        (bucket, index) =>
          `${index === 0 ? "M" : "L"}${x(bucket.start + BUCKET_MS / 2)} ${y(value(index))}`,
      )
      .join("");
  const outageTo = Math.min(sim.now, INCIDENT.atMs + INCIDENT.durationMs);

  const status = (() => {
    switch (runPhase.kind) {
      case "healthy":
        return copy.story.healthy;
      case "incident":
        return copy.status.incident((runPhase.leftMs / 1000).toFixed(1));
      case "watching":
        return copy.status.watching;
      case "stuck":
        return copy.status.stuck((runPhase.sinceMs / 1000).toFixed(1));
      case "recovered":
        return copy.status.recovered((runPhase.afterMs / 1000).toFixed(1));
    }
  })();
  const nodeLabel = (index: number) =>
    index === 0 ? copy.users : index === XS.length - 1 ? copy.backend : copy.service(index);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {LANES.map((points, hop) => {
        const rate = rates[hop] ?? 0;
        const tone = hopTone(rate, users);
        const mid = ((points[0]?.[0] ?? 0) + (points[1]?.[0] ?? 0)) / 2;
        return (
          <g key={hop}>
            <Lane points={points} tone={tone} weight={loadWeight(rate, 160, 1.2, 4.5)} />
            {hopDots(rate, sim.now, 60, 4).map((t, dot) => (
              <Packet
                key={dot}
                points={points}
                t={t}
                tone={tone === "block" ? "block" : "on"}
                r={2.6}
              />
            ))}
            <Label x={mid} y={Y - 14} size={10} mono tone={tone === "block" ? "block" : "idle"}>
              {copy.story.perSecond(rate)}
            </Label>
          </g>
        );
      })}
      {XS.map((nodeX, index) => {
        const isBackend = index === XS.length - 1;
        return (
          <Node
            key={nodeX}
            x={nodeX}
            y={Y}
            w={NODE.w}
            h={NODE.h}
            radius={7}
            role={index === 0 ? "client" : isBackend ? "store" : "service"}
            glyph={index === 0 ? "users" : isBackend ? "database" : "service"}
            glyphScale={0.7}
            label={nodeLabel(index)}
            fontSize={10}
            tone={isBackend && (capacityNow === 0 || overloaded) ? "fail" : undefined}
          />
        );
      })}
      {XS.slice(1, -1).map((nodeX, index) =>
        sim.retries(index + 1) ? (
          <LoopMark
            key={nodeX}
            x={nodeX}
            y={Y - NODE.h / 2 - 10}
            size={11}
            tone={(rates[index + 1] ?? 0) > users * 1.05 ? "block" : "idle"}
          />
        ) : null,
      )}
      <Label
        x={XS[3]}
        y={Y - NODE.h / 2 - 10}
        size={12}
        weight={700}
        mono
        tone={factor > 1.2 ? "block" : "on"}
      >
        {`×${factor.toFixed(1)}`}
      </Label>
      <Label
        x={XS[3] + NODE.w / 2}
        anchor="end"
        y={Y + NODE.h / 2 + 12}
        size={10}
        mono
        tone={overloaded ? "fail" : "idle"}
      >
        {copy.queue(sim.queueLength, QUEUE_LIMIT)}
      </Label>
      <Label x={XS[3] + NODE.w / 2} anchor="end" y={Y + NODE.h / 2 + 26} size={10} mono>
        {copy.capacity(capacityNow)}
      </Label>

      <Label x={CHART.x} y={CHART.top - 14} anchor="start" size={10}>
        {copy.story.chart}
      </Label>
      {sim.now > INCIDENT.atMs ? (
        <rect
          x={x(INCIDENT.atMs)}
          y={CHART.top}
          width={Math.max(0, x(outageTo) - x(INCIDENT.atMs))}
          height={CHART.bottom - CHART.top}
          fill={toneColor("fail")}
          opacity={0.1}
        />
      ) : null}
      <path d={`M${CHART.x} ${CHART.bottom}H${CHART.x + CHART.w}`} stroke={WIRE} strokeWidth={1} />
      <Label x={CHART.x - 4} y={CHART.top} anchor="end" size={9} mono>
        {CHART.max}
      </Label>
      {finished.length > 1 ? (
        <>
          <path
            d={line((index) => perSecond(finished[index]?.capacity ?? 0))}
            fill="none"
            stroke={WIRE}
            strokeWidth={1.2}
            strokeDasharray="3 2"
          />
          <path
            d={line((index) => perSecond(finished[index]?.offered ?? 0))}
            fill="none"
            stroke={toneColor("block")}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
        </>
      ) : null}
      {Array.from({ length: Math.floor(scene.runMs / 1000) + 1 }, (_, second) => (
        <Label key={second} x={x(second * 1000)} y={CHART.bottom + 11} size={9} mono>
          {`${second}s`}
        </Label>
      ))}

      {ended ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 12}
          anchor="end"
          size={12}
          weight={700}
          tone={runPhase.kind === "recovered" ? "on" : "fail"}
        >
          {`${status}, ${copy.story.wasted(sim.totals().wasted)}`}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={11} tone="on">
          {status}
        </Label>
      )}
    </Diagram>
  );
}
