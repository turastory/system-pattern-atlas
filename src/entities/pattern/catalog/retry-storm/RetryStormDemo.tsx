import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/retry-storm/copy";
import {
  BACKOFF,
  BUCKET_MS,
  BUDGET,
  RECOVERY_BUCKETS,
  RetryStormSimulation,
  type RetryAt,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import {
  chartMax,
  flowNodes,
  flowPackets,
  perSecond,
  recentBuckets,
} from "@/entities/pattern/catalog/retry-storm/stage";
import { useLocale } from "@/shared/i18n/locale";
import { PlaybackBar, Segmented, Slider, Stat, Toggle } from "@/shared/sim/controls";
import { useTicker } from "@/shared/sim/useTicker";
import { FlowRow, LineChart } from "@/shared/sim/visuals";

const CAPACITY = 100;
const INCIDENT_MS = 3000;
const CHART_BUCKETS = 60; // 30 s of 0.5 s buckets
/** How long after an incident the stage waits before calling the backend stuck. */
const WATCH_MS = (RECOVERY_BUCKETS + 1) * BUCKET_MS;
const DEFAULT_PARAMS: SimulationParams = {
  layers: 2,
  maxAttempts: 3,
  retryAt: "every",
  backoff: false,
  budget: false,
  usersPerSecond: 50,
  capacityPerSecond: CAPACITY,
};

const seconds = (ms: number) => (ms / 1000).toFixed(1);

export function RetryStormDemo() {
  const locale = useLocale();
  const copy = COPY[locale];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [incidentPercent, setIncidentPercent] = useState(0);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  // The model is mutable; `frame` re-renders after each change to it.
  const [sim, setSim] = useState(() => new RetryStormSimulation(DEFAULT_PARAMS));
  const [, setFrame] = useState(0);

  const advance = (ms: number) => {
    sim.advance(ms);
    setFrame((frame) => frame + 1);
  };
  useTicker(running, advance, { speed });

  /** Layers, attempts and where to retry shape the chain, so they restart the run. */
  const restart = (change: Partial<SimulationParams>) => {
    const next = { ...params, ...change };
    setParams(next);
    setSim(new RetryStormSimulation(next));
  };
  /** Load, backoff and the budget change during the run, as an operator could. */
  const updateLive = (
    change: Partial<Pick<SimulationParams, "usersPerSecond" | "backoff" | "budget">>,
  ) => {
    setParams((current) => ({ ...current, ...change }));
    sim.update(change);
    setFrame((frame) => frame + 1);
  };

  const nodes = flowNodes(sim, copy, 480, 44);
  const buckets = recentBuckets(sim, CHART_BUCKETS);
  const offered = buckets.map((bucket) => (bucket ? perSecond(bucket.offered) : 0));
  const served = buckets.map((bucket) => (bucket ? perSecond(bucket.served) : 0));
  const capacity = buckets.map((bucket) => (bucket ? perSecond(bucket.capacity) : CAPACITY));
  const success = buckets.map((bucket) => {
    const done = bucket ? bucket.userSucceeded + bucket.userFailed : 0;
    return bucket && done > 0
      ? (bucket.userSucceeded / done) * 100
      : bucket && bucket.users > 0
        ? 0
        : 100;
  });
  const top = chartMax(offered, CAPACITY);

  const amplification = sim.amplification();
  const successRate = sim.userSuccessRate();
  const lastSecond = sim.totals(
    Math.floor(sim.now / 500) * 500 - 1000,
    Math.floor(sim.now / 500) * 500,
  );
  const incident = sim.incidents.at(-1);
  const inIncident = incident !== undefined && sim.now < incident.until;
  const recoveredAt = sim.recoveredAt();
  const status = inIncident
    ? copy.statusIncident(seconds(incident.until - sim.now))
    : recoveredAt === undefined
      ? copy.statusHealthy
      : recoveredAt === null && sim.now - (incident?.until ?? 0) < WATCH_MS
        ? copy.statusWatching
        : recoveredAt === null
          ? copy.statusStuck(seconds(sim.now - (incident?.until ?? 0)))
          : copy.statusRecovered(seconds(recoveredAt - (incident?.until ?? 0)));
  const statusTone =
    inIncident || (recoveredAt === null && sim.now - (incident?.until ?? 0) >= WATCH_MS)
      ? "border-rose-200 bg-rose-50 text-rose-900"
      : "border-slate-200 bg-slate-50 text-slate-700";
  const tokens = sim.throttles
    .map((throttle, index) => (throttle ? `${index + 1}: ${throttle.tokens.toFixed(1)}` : null))
    .filter((item) => item !== null);

  return (
    <section aria-label={copy.title} className="grid w-full max-w-3xl gap-3 text-slate-900">
      <PlaybackBar
        running={running}
        onRunningChange={setRunning}
        onStep={() => advance(500)}
        speed={speed}
        onSpeedChange={setSpeed}
        copy={copy.playback}
      >
        {copy.clock(seconds(sim.now))}
      </PlaybackBar>

      <div className="rounded-lg border border-slate-200 bg-white px-3 pt-2">
        <FlowRow
          title={copy.title}
          width={480}
          height={62}
          y={22}
          nodeWidth={params.layers >= 3 ? 52 : 64}
          fontSize={11}
          nodes={nodes}
          packets={flowPackets(sim, nodes)}
        />
      </div>

      <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label={copy.amplification}
            value={
              <span>
                ×{amplification.toFixed(1)}{" "}
                <span className="text-xs font-normal text-slate-500">
                  {copy.maxAmplification(sim.maxAmplification())}
                </span>
              </span>
            }
            tone={amplification > 1.2 ? "bad" : "neutral"}
          />
          <Stat
            label={copy.userSuccess}
            value={successRate === -1 ? "-" : `${Math.round(successRate * 100)}%`}
            tone={successRate !== -1 && successRate < 0.99 ? "bad" : "good"}
          />
          <Stat
            label={copy.offeredVsCapacity}
            value={`${lastSecond.offered}/${Math.round(lastSecond.capacity)}`}
            tone={lastSecond.offered > lastSecond.capacity ? "bad" : "neutral"}
          />
          <Stat label={copy.waiting} value={sim.usersWaiting} tone="muted" />
        </div>
        {tokens.length > 0 ? (
          <p className="text-[11px] text-slate-500">
            {copy.tokens} (maxTokens {BUDGET.maxTokens}): {tokens.join(", ")}
          </p>
        ) : null}
        <p role="status" className={`rounded-md border px-2 py-1.5 text-xs ${statusTone}`}>
          {status}
        </p>
      </div>

      <div className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
          <span>{copy.chartTitle}</span>
          <span className="text-rose-600">● {copy.legendOffered}</span>
          <span className="text-emerald-600">● {copy.legendServed}</span>
          <span className="text-slate-400">● {copy.legendCapacity}</span>
          <span className="ml-auto tabular-nums">{copy.chartMax(top)}</span>
        </div>
        <LineChart
          title={copy.chartTitle}
          width={480}
          height={64}
          max={top}
          series={[
            { label: "capacity", values: capacity, color: "#94a3b8" },
            { label: "served", values: served, color: "#059669" },
            { label: "offered", values: offered, color: "#e11d48" },
          ]}
        />
        <p className="text-[11px] text-slate-500">{copy.successTitle}</p>
        <LineChart
          title={copy.successTitle}
          width={480}
          height={32}
          max={100}
          series={[{ label: "success", values: success, color: "#334155" }]}
        />
      </div>

      <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Slider
            label={copy.incidentCapacity}
            value={incidentPercent}
            min={0}
            max={75}
            step={25}
            format={(value) => `${value}%`}
            onChange={setIncidentPercent}
          />
          <button
            type="button"
            onClick={() => {
              sim.startIncident(INCIDENT_MS, incidentPercent / 100);
              setFrame((frame) => frame + 1);
            }}
            disabled={inIncident}
            className="min-h-8 rounded-md border border-rose-300 bg-rose-50 px-3 text-xs text-rose-800 hover:bg-rose-100 disabled:opacity-40"
          >
            {copy.startIncident(INCIDENT_MS / 1000)}
          </button>
        </div>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          <Slider
            label={copy.usersPerSecond}
            value={params.usersPerSecond}
            min={10}
            max={90}
            step={10}
            format={(value) => `${value}/s`}
            onChange={(value) => updateLive({ usersPerSecond: value })}
          />
          <Slider
            label={copy.layers}
            value={params.layers}
            min={1}
            max={4}
            onChange={(value) => restart({ layers: value })}
          />
          <Slider
            label={`${copy.maxAttempts} (maxAttempts)`}
            value={params.maxAttempts}
            min={1}
            max={5}
            onChange={(value) => restart({ maxAttempts: value })}
          />
          <div className="grid gap-1 text-xs text-slate-700">
            <span>{copy.retryAt}</span>
            <Segmented<RetryAt>
              label={copy.retryAt}
              value={params.retryAt}
              options={[
                { value: "every", label: copy.retryEvery },
                { value: "last", label: copy.retryLast },
              ]}
              onChange={(value) => restart({ retryAt: value })}
            />
          </div>
        </div>
        <div className="grid gap-1">
          <Toggle
            label={`${copy.backoff} (initialBackoff ${BACKOFF.initialBackoffMs / 1000}s, maxBackoff ${BACKOFF.maxBackoffMs / 1000}s, backoffMultiplier ${BACKOFF.backoffMultiplier})`}
            checked={params.backoff}
            onChange={(checked) => updateLive({ backoff: checked })}
          />
          <Toggle
            label={`${copy.budget} (retryThrottling maxTokens ${BUDGET.maxTokens}, tokenRatio ${BUDGET.tokenRatio})`}
            checked={params.budget}
            onChange={(checked) => updateLive({ budget: checked })}
          />
        </div>
        <p className="text-[11px] text-slate-500">{copy.structureNote}</p>
        <p className="text-[11px] text-slate-500">{copy.modelNote}</p>
      </div>
    </section>
  );
}
