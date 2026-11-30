import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/circuit-breaker/copy";
import {
  CircuitBreakerSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";
import { packetsFor, STATE_TONE } from "@/entities/pattern/catalog/circuit-breaker/stage";
import type { CircuitBreakerConfig } from "@/snippets/circuit-breaker/circuitBreaker";
import { useLocale } from "@/shared/i18n/locale";
import { PlaybackBar, Slider, Stat } from "@/shared/sim/controls";
import { useTicker } from "@/shared/sim/useTicker";
import { FlowRow, LineChart, OutcomeStrip, StateMachine } from "@/shared/sim/visuals";

const CALLS_PER_SECOND = 5;
const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureRateThreshold: 50,
  slidingWindowSize: 10,
  minimumNumberOfCalls: 10,
  waitDurationInOpenStateMs: 5000,
  permittedNumberOfCallsInHalfOpenState: 3,
};

function createSimulation(config: CircuitBreakerConfig) {
  const params: SimulationParams = { config, callsPerSecond: CALLS_PER_SECOND };
  return new CircuitBreakerSimulation(params);
}

export function CircuitBreakerDemo() {
  const locale = useLocale();
  const copy = COPY[locale];
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [failurePercent, setFailurePercent] = useState(0);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  // The simulation object is mutable and advanced in place; `frame` re-renders after each step.
  const [sim, setSim] = useState(() => createSimulation(DEFAULT_CONFIG));
  const [, setFrame] = useState(0);

  const advance = (ms: number) => {
    sim.advance(ms, failurePercent / 100);
    setFrame((frame) => frame + 1);
  };
  useTicker(running, advance, { speed });

  const updateConfig = (change: Partial<CircuitBreakerConfig>) => {
    const next = { ...config, ...change };
    // The window and the minimum move together on this stage.
    next.minimumNumberOfCalls = next.slidingWindowSize;
    setConfig(next);
    setSim(createSimulation(next));
  };

  const state = sim.breaker.getState();
  const outcomes = sim.breaker.getOutcomes();
  const windowSize =
    state === "HALF_OPEN" ? config.permittedNumberOfCallsInHalfOpenState : config.slidingWindowSize;
  const failureRate = sim.breaker.getFailureRate();
  const buckets = sim.recentBuckets();
  const totals = sim.buckets.reduce(
    (sum, bucket) => ({
      reached: sum.reached + bucket.reached,
      rejected: sum.rejected + bucket.rejected,
    }),
    { reached: 0, rejected: 0 },
  );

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
        {copy.clock((sim.now / 1000).toFixed(1))}
      </PlaybackBar>

      <div className="rounded-lg border border-slate-200 bg-white px-3 pt-2">
        <FlowRow
          title={copy.title}
          width={480}
          height={62}
          y={22}
          nodeWidth={96}
          fontSize={12}
          nodes={[
            { id: "client", label: copy.client, x: 60 },
            {
              id: "breaker",
              label: copy.breaker,
              x: 240,
              badge: state,
              badgeTone: STATE_TONE[state],
            },
            {
              id: "service",
              label: copy.service,
              x: 420,
              badge: failurePercent === 0 ? copy.healthy : copy.failing(failurePercent),
              badgeTone: failurePercent === 0 ? "ok" : failurePercent >= 50 ? "fail" : "warn",
            },
          ]}
          packets={packetsFor(sim.calls, sim.now)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-1 text-[11px] text-slate-500">{copy.stateTitle}</p>
          <StateMachine
            title={copy.stateTitle}
            width={320}
            height={128}
            nodeWidth={84}
            nodeHeight={24}
            current={state}
            nodes={[
              { id: "CLOSED", label: "CLOSED", x: 52, y: 16, tone: "ok" },
              { id: "OPEN", label: "OPEN", x: 268, y: 16, tone: "fail" },
              { id: "HALF_OPEN", label: "HALF_OPEN", x: 160, y: 112, tone: "warn" },
            ]}
            edges={[
              { from: "CLOSED", to: "OPEN", label: copy.edges.open },
              { from: "OPEN", to: "HALF_OPEN", label: copy.edges.wait, bend: -30 },
              { from: "HALF_OPEN", to: "OPEN", label: copy.edges.reopen, bend: -30 },
              { from: "HALF_OPEN", to: "CLOSED", label: copy.edges.close, bend: -18 },
            ]}
          />
        </div>
        <div className="grid content-start gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="grid gap-1">
            <span className="text-[11px] text-slate-500">{copy.windowTitle(state)}</span>
            {state === "OPEN" ? (
              <span className="text-xs text-slate-500">{copy.noWindow}</span>
            ) : (
              <OutcomeStrip
                title={copy.windowTitle(state)}
                slots={windowSize}
                size={windowSize > 20 ? 9 : 14}
                outcomes={outcomes.map((failed) => (failed ? "fail" : "ok"))}
              />
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat
              label={copy.failureRate}
              value={
                failureRate === -1
                  ? state === "OPEN"
                    ? "-"
                    : copy.collecting(
                        outcomes.length,
                        Math.min(config.minimumNumberOfCalls, windowSize),
                      )
                  : `${Math.round(failureRate)}%`
              }
              tone={failureRate >= config.failureRateThreshold ? "bad" : "neutral"}
            />
            <Stat label={copy.reached} value={totals.reached} />
            <Stat label={copy.rejected} value={totals.rejected} tone="muted" />
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="mb-1 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
          <span>{copy.chartTitle}</span>
          <span className="text-slate-700">● {copy.legendReached}</span>
          <span className="text-rose-600">● {copy.legendFailed}</span>
          <span className="text-slate-400">● {copy.legendRejected}</span>
        </div>
        <LineChart
          title={copy.chartTitle}
          width={480}
          height={56}
          max={CALLS_PER_SECOND}
          series={[
            { label: "reached", values: buckets.map((bucket) => bucket.reached), color: "#334155" },
            { label: "failed", values: buckets.map((bucket) => bucket.failed), color: "#e11d48" },
            {
              label: "rejected",
              values: buckets.map((bucket) => bucket.rejected),
              color: "#94a3b8",
            },
          ]}
        />
      </div>

      <div className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Slider
            label={copy.serviceFailureRate}
            value={failurePercent}
            min={0}
            max={100}
            step={10}
            format={(value) => `${value}%`}
            onChange={setFailurePercent}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFailurePercent(100)}
              className="min-h-8 rounded-md border border-rose-300 bg-rose-50 px-3 text-xs text-rose-800 hover:bg-rose-100"
            >
              {copy.startOutage}
            </button>
            <button
              type="button"
              onClick={() => setFailurePercent(0)}
              className="min-h-8 rounded-md border border-emerald-300 bg-emerald-50 px-3 text-xs text-emerald-800 hover:bg-emerald-100"
            >
              {copy.recover}
            </button>
          </div>
        </div>
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          <Slider
            label={`${copy.threshold} (failureRateThreshold)`}
            value={config.failureRateThreshold}
            min={10}
            max={90}
            step={10}
            format={(value) => `${value}%`}
            onChange={(value) => updateConfig({ failureRateThreshold: value })}
          />
          <Slider
            label={`${copy.windowSize} (slidingWindowSize)`}
            value={config.slidingWindowSize}
            min={4}
            max={30}
            onChange={(value) => updateConfig({ slidingWindowSize: value })}
          />
          <Slider
            label={`${copy.wait} (waitDurationInOpenState)`}
            value={config.waitDurationInOpenStateMs}
            min={1000}
            max={15000}
            step={1000}
            format={(value) => `${value / 1000}s`}
            onChange={(value) => updateConfig({ waitDurationInOpenStateMs: value })}
          />
          <Slider
            label={`${copy.trials} (permittedNumberOfCallsInHalfOpenState)`}
            value={config.permittedNumberOfCallsInHalfOpenState}
            min={1}
            max={10}
            onChange={(value) => updateConfig({ permittedNumberOfCallsInHalfOpenState: value })}
          />
        </div>
        <p className="text-[11px] text-slate-500">{copy.configNote}</p>
      </div>
    </section>
  );
}
