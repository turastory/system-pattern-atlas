import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/connection-pool-exhaustion/copy";
import {
  ConnectionPoolSimulation,
  DEFAULT_PARAMS,
  TICK_MS,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";
import {
  formatMs,
  inUse,
  latencyTone,
  ordersLatency,
  permitsOf,
  stagePhase,
  TRIGGER_MS,
  waitingOn,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/stage";
import type { PoolRun } from "@/entities/pattern/catalog/connection-pool-exhaustion/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 248;
/** The thumbnail's layout at about twice the size: database, pool, queue, the two endpoints. */
const Y = 70;
const DB_X = 36;
const POOL = { x: 82, y: Y - 26, w: 120, h: 52 } as const;
const REPORT_POOL = { x: 82, y: Y + 50, w: 72, h: 24 } as const;
const QUEUE = { x: 216, y: Y - 5, w: 34, h: 10 } as const;
const CLIENT_X = 304;
const ORDERS_Y = Y - 22;
const REPORTS_Y = Y + 22;
const VALUE_Y = 200;
const HOLD_MS = 1_200;

/** Replays a run from the start up to `ms`: the trigger fires at TRIGGER_MS. */
export function playRun(run: PoolRun, ms: number, from?: ConnectionPoolSimulation) {
  const sim = from && from.now <= ms ? from : new ConnectionPoolSimulation(run.params);
  if (sim.now < TRIGGER_MS && ms >= TRIGGER_MS) {
    sim.advance(TRIGGER_MS - sim.now);
    sim.fire(run.trigger);
  }
  if (sim.now < ms) sim.advance(ms - sim.now);
  return sim;
}

/** Keeps the run between frames, so a frame costs only the ticks since the last one. */
class Player {
  private sim: ConnectionPoolSimulation | undefined;

  constructor(private readonly run: PoolRun) {}

  at(ms: number): ConnectionPoolSimulation {
    this.sim = playRun(this.run, ms, this.sim);
    return this.sim;
  }
}

/** The status line, as the detail stage words it. */
export function statusOf(sim: ConnectionPoolSimulation, copy: Copy): { text: string; tone: Tone } {
  const phase = stagePhase(sim);
  if (phase === "steady") return { text: copy.story.steady, tone: "idle" };
  if (phase === "held") return { text: copy.status.held, tone: "on" };
  return phase === "waiting"
    ? { text: copy.status.waiting, tone: "block" }
    : { text: copy.status["timing-out"], tone: "fail" };
}

/**
 * One fixed run of the connection pool model, looping without controls: PostgreSQL, the
 * HikariCP pool (and a /reports pool when the run has one) with each connection tagged by its
 * holder, the line of waiting requests, /orders and /reports, then /orders latency, /orders
 * failures and one count the chapter is about, and a status line.
 */
export function PoolScene({ run }: { readonly run: PoolRun }) {
  const copy = COPY[useLocale()];
  const period = run.runMs / run.speed + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ms = Math.min(run.runMs, Math.floor((time * run.speed) / TICK_MS) * TICK_MS);
  const [player] = useState(() => new Player(run));
  const sim = player.at(ms);

  const size = sim.params.maximumPoolSize;
  const reportPool = sim.params.reportPoolSize;
  const waiting = waitingOn(sim, "main");
  const full = inUse(sim, "main") >= size && waiting > 0;
  const latency = ordersLatency(sim);
  const totals = sim.totals();
  const reportsSlow = sim.params.reportsQueryMs > DEFAULT_PARAMS.reportsQueryMs;
  const status = statusOf(sim, copy);
  const extra =
    run.count === "cancelled"
      ? { caption: copy.story.cancelled, value: totals.statementTimeouts, tone: "block" as Tone }
      : run.count === "leaks"
        ? { caption: copy.story.leaks, value: totals.leakWarnings, tone: "fail" as Tone }
        : run.count === "reports-waiting"
          ? {
              caption: copy.story.reportsWaiting,
              value: reportPool === null ? 0 : waitingOn(sim, "reports"),
              tone: "block" as Tone,
            }
          : { caption: copy.story.waiting, value: waiting, tone: "block" as Tone };

  const toDb: Point[] = [
    [POOL.x - 4, Y],
    [DB_X + 26, Y],
  ];
  const toPool: Point[] = [
    [QUEUE.x - 4, Y],
    [POOL.x + POOL.w + 4, Y],
  ];
  const ordersIn: Point[] = [
    [CLIENT_X - 34, ORDERS_Y],
    [QUEUE.x + QUEUE.w + 12, ORDERS_Y],
    [QUEUE.x + QUEUE.w + 3, Y - 3],
  ];
  const reportsIn: Point[] =
    reportPool === null
      ? [
          [CLIENT_X - 34, REPORTS_Y],
          [QUEUE.x + QUEUE.w + 12, REPORTS_Y],
          [QUEUE.x + QUEUE.w + 3, Y + 3],
        ]
      : [
          [CLIENT_X - 34, REPORTS_Y],
          [QUEUE.x + QUEUE.w / 2, REPORTS_Y],
          [QUEUE.x + QUEUE.w / 2, REPORT_POOL.y + REPORT_POOL.h / 2],
          [REPORT_POOL.x + REPORT_POOL.w + 4, REPORT_POOL.y + REPORT_POOL.h / 2],
        ];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.story.at((sim.now / 1000).toFixed(1))}
      </Label>
      <Label x={WIDTH - 8} y={12} anchor="end" size={10.5} mono>
        {run.setting}
      </Label>

      <Lane points={toDb} tone={reportsSlow ? "fail" : "on"} weight={2} />
      <Lane points={toPool} tone={full ? "block" : "on"} weight={2} />
      <Lane points={ordersIn} tone={waiting > 0 ? "block" : "on"} weight={2.2} />
      <Lane points={reportsIn} tone="on" weight={2} />

      <Node
        x={DB_X}
        y={Y}
        w={48}
        h={56}
        radius={9}
        role="store"
        glyph="database"
        glyphScale={0.95}
      />
      <Label x={DB_X} y={Y + 40} size={10}>
        {copy.db}
      </Label>
      <Label x={DB_X} y={Y + 54} size={10} mono>
        {copy.story.running(sim.runningQueries)}
      </Label>

      <PermitPool
        {...POOL}
        size={size}
        rows={2}
        pad={5}
        gap={3}
        tagSize={9}
        permits={permitsOf(sim, "main")}
        {...(full ? { tone: "block" as const } : {})}
      />
      <Label x={POOL.x + POOL.w / 2} y={POOL.y - 10} size={10} mono>
        {`HikariCP ${copy.inUse(inUse(sim, "main"), size)}`}
      </Label>
      {reportPool !== null ? (
        <>
          <PermitPool
            {...REPORT_POOL}
            size={reportPool}
            rows={1}
            pad={4}
            gap={3}
            tagSize={9}
            permits={permitsOf(sim, "reports")}
          />
          <Label x={REPORT_POOL.x + REPORT_POOL.w / 2} y={REPORT_POOL.y + 36} size={10} mono>
            {copy.reportsPool(inUse(sim, "reports"), reportPool)}
          </Label>
        </>
      ) : null}
      <Cells
        {...QUEUE}
        slots={4}
        gap={1.4}
        tones={Array.from({ length: Math.min(4, waiting) }, () => "block" as const)}
      />

      <Node
        x={CLIENT_X}
        y={ORDERS_Y}
        w={66}
        h={26}
        radius={6}
        role="client"
        {...(latency.ms >= 1000 ? { tone: "fail" as const } : {})}
      >
        <Label x={CLIENT_X} y={ORDERS_Y} size={10} mono>
          {copy.orders}
        </Label>
      </Node>
      <Node
        x={CLIENT_X}
        y={REPORTS_Y}
        w={66}
        h={26}
        radius={6}
        role="client"
        {...(reportsSlow ? { tone: "fail" as const } : {})}
      >
        <Label x={CLIENT_X} y={REPORTS_Y} size={10} mono>
          {copy.reports}
        </Label>
      </Node>
      <Label x={CLIENT_X} y={REPORTS_Y + 24} size={9.5} mono tone={reportsSlow ? "fail" : "idle"}>
        {copy.query(formatMs(sim.params.reportsQueryMs))}
      </Label>

      <ValueLabel
        x={62}
        y={VALUE_Y}
        size={18}
        captionSize={9.5}
        caption={copy.ordersLatency}
        value={`${formatMs(latency.ms)}${latency.waiting ? "+" : ""}`}
        tone={latencyTone(latency.ms)}
      />
      <ValueLabel
        x={176}
        y={VALUE_Y}
        size={18}
        captionSize={9.5}
        caption={copy.story.failed}
        value={String(totals.ordersFailed)}
        tone={totals.ordersFailed > 0 ? "fail" : "on"}
      />
      <ValueLabel
        x={290}
        y={VALUE_Y}
        size={18}
        captionSize={9.5}
        caption={extra.caption}
        value={String(extra.value)}
        tone={extra.value > 0 ? extra.tone : "on"}
      />

      <Label x={WIDTH / 2} y={234} size={11.5} weight={700} tone={status.tone}>
        {status.text}
      </Label>
    </Diagram>
  );
}
