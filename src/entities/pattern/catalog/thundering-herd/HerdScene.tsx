import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/thundering-herd/copy";
import { HostGrid } from "@/entities/pattern/catalog/thundering-herd/HostGrid";
import { ELAPSE_MS, TICK_MS } from "@/entities/pattern/catalog/thundering-herd/simulation";
import {
  arrivalBins,
  BIN_MS,
  clockText,
  finalTotals,
  formatSeconds,
  gridShape,
  hostTone,
  replay,
  sameDelays,
  stepTones,
} from "@/entities/pattern/catalog/thundering-herd/stage";
import type { HerdRun } from "@/entities/pattern/catalog/thundering-herd/story";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { FAINT, INK, type Tone } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 248;
/** The thumbnail's layout at about twice the size: the fleet, the service, arrivals per second. */
const GRID = { x: 14, y: 30, w: 128, h: 96 } as const;
const MID = GRID.y + GRID.h / 2;
const SERVICE_X = 222;
const COUNT_X = 312;
const BASE = 206;
const BAR_H = 50;
/** Every scene's run ends within 12 s of the calendar time. */
const SCALE: TimeScale = { x: 42, w: 288, maxMs: 12_000 };

/** Simulated ms per real ms: a run of up to 12.5 s plays in about 6 s. */
const SPEED = 2;
const HOLD_MS = 1_200;

/** The status line: waiting for the hour, calling, the herd's 503s, then the outcome. */
export function statusAt(run: HerdRun, ms: number, copy: Copy): { text: string; tone: Tone } {
  const sim = replay(run.params, ms, run.hour);
  const totals = sim.totals();
  if (!sim.elapsed) return { text: copy.story.waiting, tone: "idle" };
  if (sim.finished())
    return totals.rejected > 0
      ? { text: copy.status.failed(totals.rejected), tone: "fail" }
      : { text: copy.status.done(formatSeconds(totals.doneAt - ELAPSE_MS)), tone: "on" };
  return totals.rejected > 0
    ? { text: copy.status.herd, tone: "fail" }
    : { text: copy.story.calling, tone: "on" };
}

/**
 * One fixed run of the thundering herd model, looping without controls: the hosts as cells, the
 * report service with its queue, the calls that arrived each second since the calendar time
 * under the service's capacity, and a status line. A scene that compares hours also counts the
 * hosts whose delay equals the one they had the hour before.
 */
export function HerdScene({ run }: { readonly run: HerdRun }) {
  const copy = COPY[useLocale()];
  const { params, hour } = run;
  const period = run.runMs / SPEED + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ms = Math.min(run.runMs, Math.floor((time * SPEED) / TICK_MS) * TICK_MS);
  const sim = useMemo(() => replay(params, ms, hour), [params, ms, hour]);
  const max = useMemo(
    () => Math.max(finalTotals(params, hour).peakPerSecond, params.capacityPerSecond * 2),
    [params, hour],
  );
  const previous = useMemo(
    () => (run.compare ? replay(params, 0, hour - 1).hosts.map((host) => host.sendAt) : null),
    [params, hour, run.compare],
  );
  const totals = sim.totals();
  const steps = stepTones(sim);
  const queued = sim.ticks.at(-1)?.queued ?? 0;
  const status = statusAt(run, ms, copy);
  const capacityY = BASE - (params.capacityPerSecond / max) * BAR_H;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {clockText(hour, sim.now)}
      </Label>
      <Label x={WIDTH - 8} y={12} anchor="end" size={10.5} mono>
        {run.setting}
      </Label>

      <Lane
        points={[
          [GRID.x + GRID.w + 6, MID],
          [SERVICE_X - 34, MID],
        ]}
        tone={steps[1]}
        weight={2}
      />
      <HostGrid
        x={GRID.x}
        y={GRID.y}
        w={GRID.w}
        h={GRID.h}
        {...gridShape(params.hosts, GRID.w / GRID.h)}
        gap={1.4}
        tones={sim.hosts.map(hostTone)}
      />
      <Label x={GRID.x + GRID.w / 2} y={GRID.y + GRID.h + 10} size={10}>
        {copy.hosts(params.hosts)}
      </Label>
      {previous ? (
        <Label x={SERVICE_X + 14} y={MID + 64} size={9.5} mono>
          {copy.story.sameDelay(sameDelays(previous, sim.hosts), params.hosts)}
        </Label>
      ) : null}

      <Node
        x={SERVICE_X}
        y={MID}
        w={60}
        h={46}
        radius={9}
        role="service"
        glyph="service"
        glyphScale={0.95}
        tone={steps[3] === "fail" ? "fail" : undefined}
      />
      <Label x={SERVICE_X} y={MID + 34} size={10}>
        {copy.service(params.capacityPerSecond)}
      </Label>
      <Label x={SERVICE_X} y={MID + 48} size={10} tone={steps[2]} mono>
        {copy.queue(queued, params.queueLimit)}
      </Label>
      <Label x={COUNT_X} y={MID - 12} size={12} weight={700} tone="on" mono>
        {copy.story.served(totals.served)}
      </Label>
      <Label
        x={COUNT_X}
        y={MID + 12}
        size={12}
        weight={700}
        tone={totals.rejected > 0 ? "fail" : "idle"}
        mono
      >
        {copy.story.rejected(totals.rejected)}
      </Label>

      <TimeBins
        scale={SCALE}
        binMs={BIN_MS}
        bins={arrivalBins(sim, SCALE.maxMs)}
        y={BASE}
        h={BAR_H}
        max={max}
        gap={0.2}
      />
      <path
        d={`M${SCALE.x} ${capacityY}H${SCALE.x + SCALE.w}`}
        stroke={INK}
        strokeWidth={1}
        strokeDasharray="3 2"
      />
      <Label x={SCALE.x - 4} y={capacityY} anchor="end" size={9.5} mono>
        {copy.perSecond(params.capacityPerSecond)}
      </Label>
      {sim.elapsed && !sim.finished() ? (
        <path
          d={`M${timeX(SCALE, sim.now - ELAPSE_MS)} ${BASE - BAR_H}V${BASE}`}
          stroke={FAINT}
          strokeWidth={1}
        />
      ) : null}
      <Label x={SCALE.x} y={BASE + 10} size={9.5} mono>
        0s
      </Label>
      <Label x={SCALE.x + SCALE.w} y={BASE + 10} size={9.5} mono>
        {formatSeconds(SCALE.maxMs)}
      </Label>

      <Label x={WIDTH / 2} y={236} size={11.5} weight={700} tone={status.tone}>
        {status.text}
      </Label>
    </Diagram>
  );
}
