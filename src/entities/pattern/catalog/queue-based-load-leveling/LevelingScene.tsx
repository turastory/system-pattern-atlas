import { COPY } from "@/entities/pattern/catalog/queue-based-load-leveling/copy";
import {
  activity,
  consumerPermits,
  queueCells,
} from "@/entities/pattern/catalog/queue-based-load-leveling/stage";
import {
  replayScene,
  type LevelingScene as Scene,
} from "@/entities/pattern/catalog/queue-based-load-leveling/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { GRID, INK, toneColor, type Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;
const Y = 58;
const TASKS = { x: 30, w: 48, h: 40 } as const;
const QUEUE = { x: 84, w: 120, slots: 12 } as const;
const POOL = { x: 220, w: 56, h: 34 } as const;
const STORE = { x: 318, w: 48, h: 40 } as const;
const CHART = { x: 20, y: 130, w: 312, h: 44 } as const;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2000;

/**
 * One fixed run of the load leveling model, looping with no controls: tasks, the queue (or a
 * direct call), the consumer pool, the store it writes to, and over time either the queue length
 * or the failures per second.
 */
export function LevelingScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const ended = time >= scene.runMs;
  const sim = replayScene(scene, Math.min(time, scene.runMs));
  const direct = sim.params.mode === "direct";
  const cells = queueCells(sim, QUEUE.slots);
  const failedRate = sim.rate("failed", 500);
  const nackRate = sim.rate("rejected", 500);
  const maxLength = sim.params.maxLength;
  const poolSize = Math.max(
    sim.params.scaling?.maxConsumers ?? 0,
    sim.slots.length + sim.starting.length,
  );
  const queueTone: Tone = cells.tones.includes("block")
    ? "block"
    : cells.tones.includes("fail")
      ? "fail"
      : "on";

  const chartX = (ms: number) => CHART.x + (ms / scene.runMs) * CHART.w;
  const chartY = (value: number) =>
    CHART.y + CHART.h - (Math.min(value, scene.chartMax) / scene.chartMax) * CHART.h;
  const line = sim.history.map((s) => `${chartX(s.atMs)},${chartY(s.queue)}`).join(" ");
  const failureBars = direct
    ? sim.history.flatMap((sample, index) => {
        const before = sim.history[index - 5];
        if (!before || index % 5 !== 0) return [];
        return [{ atMs: before.atMs, perSecond: (sample.failed - before.failed) * 2 }];
      })
    : [];

  const { outcome: kind } = scene;
  const outcome =
    kind === "failed"
      ? copy.outcome.failed(sim.counters.failed)
      : kind === "wait"
        ? copy.outcome.wait(sim.counters.failed, sim.counters.maxWaitMs)
        : kind === "backlog"
          ? copy.outcome.backlog(sim.queue.length, sim.counters.maxWaitMs)
          : kind === "nack"
            ? copy.outcome.nack(sim.counters.rejected, sim.counters.maxWaitMs)
            : copy.outcome.scaled(sim.slots.length, sim.peakRate("processed"));
  const outcomeTone: Tone =
    kind === "failed" || kind === "backlog" ? "fail" : kind === "nack" ? "block" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane
        points={[
          [TASKS.x + TASKS.w / 2 + 2, Y],
          [(direct ? POOL.x : QUEUE.x) - 4, Y],
        ]}
        tone="on"
        weight={sim.offeredRps > sim.capacityRps ? 2.4 : 1.4}
      />
      <Node
        x={TASKS.x}
        y={Y}
        w={TASKS.w}
        h={TASKS.h}
        radius={8}
        role="client"
        glyph="users"
        glyphScale={0.7}
        label={copy.tasks}
        fontSize={10}
      />
      <Label x={TASKS.x} y={Y + TASKS.h / 2 + 10} size={10} mono tone="on">
        {copy.rate(sim.offeredRps)}
      </Label>

      {direct ? (
        <>
          <Lane
            points={[
              [POOL.x - 14, Y + 2],
              [POOL.x - 14, Y + 30],
            ]}
            tone={failedRate > 0 ? "fail" : "idle"}
            weight={1.6}
          />
          <Label x={POOL.x - 18} y={Y + 40} size={9} mono anchor="end" tone="fail">
            {copy.failed(failedRate)}
          </Label>
        </>
      ) : (
        <>
          <Label x={QUEUE.x + QUEUE.w / 2} y={Y - 20} size={10} tone={queueTone} mono>
            {maxLength !== undefined
              ? `${copy.queue(sim.queue.length)} / ${maxLength}`
              : cells.overflow > 0
                ? `${copy.queue(sim.queue.length)} (${copy.more(cells.overflow)})`
                : copy.queue(sim.queue.length)}
          </Label>
          <Cells x={QUEUE.x} y={Y - 7} w={QUEUE.w} h={14} slots={QUEUE.slots} tones={cells.tones} />
          {maxLength !== undefined ? (
            <>
              <Lane
                points={[
                  [QUEUE.x - 8, Y + 4],
                  [QUEUE.x - 8, Y + 30],
                ]}
                tone={nackRate > 0 ? "block" : "idle"}
                weight={1.6}
              />
              <Label x={QUEUE.x - 4} y={Y + 40} size={9} mono anchor="start" tone="block">
                {copy.nack(nackRate)}
              </Label>
            </>
          ) : null}
          <Lane
            points={[
              [QUEUE.x + QUEUE.w + 3, Y],
              [POOL.x - 3, Y],
            ]}
            tone="on"
            weight={1.4}
          />
        </>
      )}

      <Label x={POOL.x + POOL.w / 2} y={Y - POOL.h / 2 - 9} size={10}>
        {copy.consumers(sim.slots.length)}
      </Label>
      <PermitPool
        x={POOL.x}
        y={Y - POOL.h / 2}
        w={POOL.w}
        h={POOL.h}
        size={Math.max(poolSize, 2)}
        rows={2}
        pad={3}
        gap={2}
        permits={consumerPermits(sim)}
      />
      <Lane
        points={[
          [POOL.x + POOL.w + 2, Y],
          [STORE.x - STORE.w / 2 - 3, Y],
        ]}
        tone="on"
        weight={sim.rate("processed") > 40 ? 2.4 : 1.4}
      />
      <Node
        x={STORE.x}
        y={Y}
        w={STORE.w}
        h={STORE.h}
        radius={8}
        role="store"
        glyph="database"
        glyphScale={0.7}
        label={copy.store}
        fontSize={10}
      />
      <Label
        x={STORE.x}
        y={Y + STORE.h / 2 + 10}
        size={10}
        mono
        tone={sim.rate("processed") > 40 ? "block" : "on"}
      >
        {copy.rate(sim.rate("processed"))}
      </Label>

      <Label x={CHART.x} y={CHART.y - 9} size={10} anchor="start">
        {direct ? copy.chart.failed : copy.chart.queue}
      </Label>
      <Label x={CHART.x + CHART.w} y={CHART.y - 9} size={9} anchor="end" mono>
        {String(scene.chartMax)}
      </Label>
      <line
        x1={CHART.x}
        x2={CHART.x + CHART.w}
        y1={CHART.y + CHART.h}
        y2={CHART.y + CHART.h}
        stroke={GRID}
      />
      {maxLength !== undefined ? (
        <Label x={CHART.x + CHART.w / 2} y={chartY(maxLength) + 9} size={9} mono>
          {copy.maxLength(maxLength)}
        </Label>
      ) : null}
      {maxLength !== undefined ? (
        <line
          x1={CHART.x}
          x2={CHART.x + CHART.w}
          y1={chartY(maxLength)}
          y2={chartY(maxLength)}
          stroke={INK}
          strokeWidth={0.8}
          strokeDasharray="3 3"
        />
      ) : null}
      {direct
        ? failureBars.map((bar) => {
            const width = (500 / scene.runMs) * CHART.w - 1;
            const top = chartY(bar.perSecond);
            return (
              <rect
                key={bar.atMs}
                x={chartX(bar.atMs) + 0.5}
                y={top}
                width={width}
                height={CHART.y + CHART.h - top}
                fill={toneColor("fail")}
              />
            );
          })
        : null}
      {!direct && sim.history.length > 1 ? (
        <polyline points={line} fill="none" stroke={toneColor(queueTone)} strokeWidth={1.6} />
      ) : null}
      <Label x={CHART.x} y={CHART.y + CHART.h + 10} size={10} anchor="start" mono>
        {copy.seconds(0)}
      </Label>
      <Label x={CHART.x + CHART.w} y={CHART.y + CHART.h + 10} size={10} anchor="end" mono>
        {copy.seconds(scene.runMs / 1000)}
      </Label>

      {ended ? (
        <Label x={WIDTH - 10} y={202} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={202} anchor="end" size={11} tone="on">
          {copy.caption[activity(sim)]}
        </Label>
      )}
    </Diagram>
  );
}
