import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/use-method/copy";
import {
  CPU,
  type CpuRun,
  MEMORY,
  POOL,
  POOL_RUNS,
  type Sample,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/use-method/simulation";
import {
  axisX,
  BUSY,
  ERROR,
  mib,
  path,
  pct,
  SATURATED,
  WIDE,
} from "@/entities/pattern/catalog/use-method/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const PX0 = 100;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

function Outcome({
  y,
  tone,
  children,
}: {
  y: number;
  tone: "fail" | "on" | "block" | "probe";
  children: string;
}) {
  return (
    <Label x={X0} y={y} anchor="start" size={9.5} mono weight={700} tone={tone}>
      {children}
    </Label>
  );
}

/** A line of `samples` between `fromMs` and `toMs` (only up to `now`), y scaled to [0, max]. */
function trace(
  samples: readonly Sample[],
  fromMs: number,
  toMs: number,
  now: number,
  base: number,
  height: number,
  max: number,
): string {
  return path(
    samples
      .filter((s) => s.ms >= fromMs && s.ms <= Math.min(toMs, now))
      .map((s) => [axisX(s.ms, fromMs, toMs, PX0, X1), base - Math.min(1, s.value / max) * height]),
  );
}

const RUN_LABEL = (copy: Copy, run: CpuRun) =>
  run === "us/cpu-steady" ? copy.steady : run === "us/cpu-burst" ? copy.burst : copy.wide;

/** Chapter 1: one-second utilization of the steady and the bursty load. */
function AverageScene({ copy, progress }: { copy: Copy; progress: number }) {
  const from = 2_000;
  const to = 18_100;
  const now = from + progress * (to - from);
  const rows: CpuRun[] = ["us/cpu-steady", "us/cpu-burst"];
  return (
    <Frame copy={copy} scene="average" height={152}>
      {rows.map((run, i) => {
        const base = 60 + i * 44;
        return (
          <g key={run}>
            <Label x={X0} y={base - 14} anchor="start" size={9} mono tone="on">
              {RUN_LABEL(copy, run)}
            </Label>
            <line x1={PX0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
            <line
              x1={PX0}
              x2={X1}
              y1={base - 30}
              y2={base - 30}
              stroke={WIRE}
              strokeWidth={0.5}
              strokeDasharray="2 2"
            />
            <path
              d={trace(CPU[run].per1s, from, to, now, base, 30, 1)}
              fill="none"
              stroke={BUSY}
              strokeWidth={1.6}
            />
            <Label x={X0} y={base - 2} anchor="start" size={9} mono>
              {pct(CPU[run].utilization)}
            </Label>
          </g>
        );
      })}
      <Label x={X1} y={22} anchor="end" size={8} mono>
        100%
      </Label>
      {progress >= 1 ? (
        <g>
          <Outcome y={128} tone="on">
            {copy.avgOutcome(
              pct(CPU["us/cpu-steady"].utilization),
              pct(CPU["us/cpu-burst"].utilization),
            )}
          </Outcome>
          <Outcome y={143} tone="block">
            {copy.wallOutcome(
              `${CPU["us/cpu-steady"].wallP50}ms`,
              `${CPU["us/cpu-burst"].wallP50}ms`,
            )}
          </Outcome>
        </g>
      ) : null}
    </Frame>
  );
}

/** Chapter 2: 100 ms utilization and throttled periods of the bursty load, 1 and 4 CPUs. */
function ThrottleScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows: CpuRun[] = ["us/cpu-burst", "us/cpu-wide"];
  const first = CPU["us/cpu-burst"].per100ms[0]!.ms;
  const reads = 30;
  const shown = Math.ceil(progress * reads);
  const max = 1.6;
  const h = 34;
  const w = (X1 - PX0) / reads;
  return (
    <Frame copy={copy} scene="throttle" height={164}>
      {rows.map((run, i) => {
        const base = 64 + i * 50;
        const quotaY = base - (1 / max) * h;
        const c = CPU[run];
        return (
          <g key={run}>
            <Label x={X0} y={base - 18} anchor="start" size={9} mono tone="on">
              {RUN_LABEL(copy, run)}
            </Label>
            <line x1={PX0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
            <line
              x1={PX0}
              x2={X1}
              y1={quotaY}
              y2={quotaY}
              stroke={FAINT}
              strokeWidth={0.8}
              strokeDasharray="3 2"
            />
            {c.per100ms.slice(0, shown).map((s, k) => {
              const height = (Math.min(max, s.value) / max) * h;
              const isThrottled = (c.throttled100ms[k]?.value ?? 0) > 0;
              return (
                <g key={s.ms}>
                  <rect
                    x={PX0 + k * w + 0.5}
                    y={base - height}
                    width={w - 1}
                    height={height}
                    fill={run === "us/cpu-wide" ? WIDE : BUSY}
                  />
                  {isThrottled ? (
                    <rect
                      x={PX0 + k * w + 0.5}
                      y={base + 2}
                      width={w - 1}
                      height={3}
                      fill={SATURATED}
                    />
                  ) : null}
                </g>
              );
            })}
            {i === 0 ? (
              <Label x={X0} y={base + 4} anchor="start" size={8} mono tone="block">
                {copy.throttledMark}
              </Label>
            ) : null}
          </g>
        );
      })}
      <line
        x1={X1 - 70}
        x2={X1 - 58}
        y1={24}
        y2={24}
        stroke={FAINT}
        strokeWidth={0.8}
        strokeDasharray="3 2"
      />
      <Label x={X1 - 54} y={24} anchor="start" size={8} mono>
        {copy.quota}
      </Label>
      <Label x={PX0} y={124} anchor="start" size={8} mono>
        {copy.axisS(Math.round(first / 1000))}
      </Label>
      <Label x={X1} y={124} anchor="end" size={8} mono>
        {copy.axisS(Math.round((first + reads * 100) / 1000))}
      </Label>
      {progress >= 1 ? (
        <g>
          <Outcome y={142} tone="block">
            {copy.throttleOutcome(
              CPU["us/cpu-burst"].throttled,
              CPU["us/cpu-burst"].periods,
              `${CPU["us/cpu-burst"].wallP50}ms`,
            )}
          </Outcome>
          <Outcome y={157} tone="probe">
            {copy.wideOutcome(`${CPU["us/cpu-wide"].wallP50}ms`)}
          </Outcome>
        </g>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: utilization, throttled share and cpu.pressure of the three CPU runs. */
function PsiScene({ copy, progress }: { copy: Copy; progress: number }) {
  const runs: CpuRun[] = ["us/cpu-steady", "us/cpu-burst", "us/cpu-wide"];
  const cols = [
    { key: "utilization", x: 132, color: BUSY },
    { key: "throttled", x: 202, color: SATURATED },
    { key: "pressure", x: 272, color: SATURATED },
  ] as const;
  const value = (run: CpuRun, key: (typeof cols)[number]["key"]) =>
    key === "utilization"
      ? CPU[run].utilization
      : key === "throttled"
        ? CPU[run].throttledShare
        : CPU[run].pressure;
  return (
    <Frame copy={copy} scene="psi" height={40 + runs.length * 28}>
      {cols.map((col) => (
        <Label key={col.key} x={col.x} y={28} anchor="start" size={9} mono weight={700}>
          {copy.cols[col.key]}
        </Label>
      ))}
      {runs.map((run, i) => {
        if (progress < i / runs.length) return null;
        const y = 48 + i * 28;
        return (
          <g key={run}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {RUN_LABEL(copy, run)}
            </Label>
            {cols.map((col) => {
              const v = value(run, col.key);
              const isHot = col.key !== "utilization" && v > 0.1;
              return (
                <g key={col.key}>
                  <rect
                    x={col.x}
                    y={y + 6}
                    width={Math.max(1, v * 60)}
                    height={4}
                    fill={col.color}
                  />
                  <Label
                    x={col.x}
                    y={y - 2}
                    anchor="start"
                    size={9}
                    mono
                    tone={isHot ? "block" : "on"}
                  >
                    {pct(v)}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
    </Frame>
  );
}

/** Chapter 4: memory.current against memory.max until the OOM kill. */
function MemoryScene({ copy, progress }: { copy: Copy; progress: number }) {
  const from = 0;
  const to = 7_000;
  const now = from + progress * (to - from);
  const base = 112;
  const h = 70;
  const max = 72 * 1024 * 1024;
  const y = (bytes: number) => base - (bytes / max) * h;
  const x = (ms: number) => axisX(ms, from, to, PX0, X1);
  const isKilled = now >= MEMORY.oomKillMs;
  return (
    <Frame copy={copy} scene="memory" height={160}>
      <line x1={PX0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      <line
        x1={PX0}
        x2={X1}
        y1={y(MEMORY.max)}
        y2={y(MEMORY.max)}
        stroke={ERROR}
        strokeWidth={0.8}
        strokeDasharray="3 2"
      />
      <Label x={X0} y={y(MEMORY.max)} anchor="start" size={8.5} mono tone="fail">
        {`${copy.memLimit} ${mib(MEMORY.max)}`}
      </Label>
      <Label x={X0} y={base - 16} anchor="start" size={8.5} mono tone="on">
        {copy.memCurrent}
      </Label>
      <path
        d={trace(MEMORY.current, from, to, now, base, h, max)}
        fill="none"
        stroke={BUSY}
        strokeWidth={1.6}
      />
      {MEMORY.pressure
        .filter((s) => s.ms <= now && s.value > 0)
        .map((s) => (
          <rect
            key={s.ms}
            x={x(s.ms) - 2}
            y={base + 3}
            width={4}
            height={Math.max(1.5, s.value * 300)}
            fill={SATURATED}
          />
        ))}
      {isKilled ? (
        <g>
          <line
            x1={x(MEMORY.oomKillMs)}
            x2={x(MEMORY.oomKillMs)}
            y1={30}
            y2={base}
            stroke={ERROR}
            strokeWidth={1.2}
          />
          <Label x={x(MEMORY.oomKillMs) + 4} y={30} anchor="start" size={8.5} mono tone="fail">
            {copy.oom}
          </Label>
        </g>
      ) : null}
      <Label x={PX0} y={128} anchor="start" size={8} mono>
        {copy.axisS(0)}
      </Label>
      <Label x={X1} y={128} anchor="end" size={8} mono>
        {copy.axisS(7)}
      </Label>
      {progress >= 1 ? (
        <g>
          <Outcome y={142} tone="fail">
            {copy.memOutcome(MEMORY.maxEvents, MEMORY.oomKill)}
          </Outcome>
          <Label x={X0} y={155} anchor="start" size={9} mono tone="block">
            {copy.memPressure(`${MEMORY.pressureTotalMs}ms`)}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

/** Chapter 5: a pool of 4 at 90% and at 125% of what it can serve. */
function PoolScene({ copy, progress }: { copy: Copy; progress: number }) {
  const to = 20_000;
  const now = progress * to;
  const max = 120;
  const h = 30;
  return (
    <Frame copy={copy} scene="pool" height={170}>
      {POOL_RUNS.map((run, i) => {
        const p = POOL[run];
        const base = 58 + i * 56;
        const x = (ms: number) => axisX(ms, 0, to, PX0, X1);
        const shown = p.samples.filter((s) => s.ms <= now);
        return (
          <g key={run}>
            <Label x={X0} y={base - 22} anchor="start" size={9} mono tone="on">
              {copy.poolRow(p.rate)}
            </Label>
            <line x1={PX0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
            {shown.map((s) => (
              <rect
                key={s.ms}
                x={x(s.ms) - 1.6}
                y={base + 2}
                width={3.2}
                height={4}
                fill={BUSY}
                opacity={s.inUse / POOL.size}
              />
            ))}
            <path
              d={path(shown.map((s) => [x(s.ms), base - Math.min(1, s.waiting / max) * h]))}
              fill="none"
              stroke={SATURATED}
              strokeWidth={1.6}
            />
            <Label x={X0} y={base - 8} anchor="start" size={8} mono tone="block">
              {copy.waiting}
            </Label>
            <Label x={X0} y={base + 4} anchor="start" size={8} mono>
              {copy.inUse}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X0}
                y={base + 16}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={p.timeouts > 0 ? "fail" : "on"}
              >
                {copy.poolOutcome(pct(p.utilization), String(p.meanWaiting.toFixed(1)), p.timeouts)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={X1} y={24} anchor="end" size={8} mono>
        {`${copy.waiting} ${max}`}
      </Label>
    </Frame>
  );
}

/** One chapter's scene, replaying its recorded run. */
export function UseMethodScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "average") return <AverageScene copy={copy} progress={progress} />;
  if (scene === "throttle") return <ThrottleScene copy={copy} progress={progress} />;
  if (scene === "psi") return <PsiScene copy={copy} progress={progress} />;
  if (scene === "memory") return <MemoryScene copy={copy} progress={progress} />;
  return <PoolScene copy={copy} progress={progress} />;
}
