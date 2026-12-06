import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/red-method/copy";
import {
  CLIENT,
  LOAD_MS,
  PHASE_START,
  PHASES,
  READING,
  ROUTES,
  type Route,
  type Sample,
  SCENE_TIMING,
  type SceneId,
  SERIES,
} from "@/entities/pattern/catalog/red-method/simulation";
import {
  axisX,
  CPU,
  ms,
  path,
  pct,
  ROUTE_COLOR,
  SATURATED,
  TROUBLE,
} from "@/entities/pattern/catalog/red-method/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 168;
const X0 = 8;
const X1 = 344;
/** The plot shows 20 s to 120 s: the [20s] windows are full from 20 s on. */
const T0 = 20_000;
const tx = (atMs: number) => axisX(atMs, T0, LOAD_MS, X0, X1);
const TOP = 46;
const BASE = 124;

type Copy = (typeof COPY)["ko" | "en"];

function Frame({ copy, scene, children }: { copy: Copy; scene: SceneId; children: ReactNode }) {
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {PHASES.map((phase, i) => {
        const from = Math.max(T0, PHASE_START[phase]);
        const to = PHASE_START[phase] + 30_000;
        return (
          <g key={phase}>
            {i % 2 === 1 ? (
              <rect
                x={tx(from)}
                y={TOP - 6}
                width={tx(to) - tx(from)}
                height={BASE - TOP + 6}
                fill={GRID}
                opacity={0.35}
              />
            ) : null}
            <Label x={(tx(from) + tx(to)) / 2} y={TOP - 12} size={8} mono>
              {copy.phases[phase]}
            </Label>
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
      {[30, 60, 90, 120].map((s) => (
        <Label key={s} x={Math.min(X1 - 8, tx(s * 1000))} y={BASE + 9} size={8} mono>
          {copy.axisS(s)}
        </Label>
      ))}
      {children}
    </Diagram>
  );
}

function Swatches({
  items,
}: {
  items: readonly { text: string; color: string; dashed?: boolean }[];
}) {
  return (
    <g>
      {items.map((item, i) => {
        const x = X0 + i * 68;
        return (
          <g key={item.text}>
            <line
              x1={x}
              x2={x + 10}
              y1={23}
              y2={23}
              stroke={item.color}
              strokeWidth={1.8}
              strokeDasharray={item.dashed ? "3 2" : undefined}
            />
            <Label x={x + 13} y={23} anchor="start" size={8.5} mono>
              {item.text}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

const short = (route: Route) => route.replace("/api/", "");

/** The part of a series inside the plot up to `now`, as a path scaled to [0, max]. */
function line(samples: readonly Sample[], now: number, max: number): string {
  const y = (v: number) => BASE - Math.min(1, v / max) * (BASE - TOP);
  return path(samples.filter((s) => s.ms >= T0 && s.ms <= now).map((s) => [tx(s.ms), y(s.value)]));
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

const minMax = (samples: readonly Sample[]) => {
  const values = samples.filter((s) => s.ms >= T0).map((s) => s.value);
  return [Math.min(...values), Math.max(...values)] as const;
};
const failed = ROUTES.reduce((sum, r) => sum + CLIENT[r].failed, 0);

/** Chapter 1: the process CPU through all three incidents. */
function CpuScene({ copy, now }: { copy: Copy; now: number }) {
  const [lo, hi] = minMax(SERIES.cpu);
  return (
    <Frame copy={copy} scene="cpu">
      <Swatches items={[{ text: copy.cpuLabel, color: CPU }]} />
      <path d={line(SERIES.cpu, now, 0.5)} fill="none" stroke={INK} strokeWidth={1.6} />
      <Label x={X1} y={23} anchor="end" size={8} mono>
        50%
      </Label>
      {now >= LOAD_MS ? (
        <g>
          <Outcome y={146} tone="on">
            {copy.cpuOutcome(pct(lo), pct(hi))}
          </Outcome>
          <Outcome y={160} tone="fail">
            {copy.failed(failed)}
          </Outcome>
        </g>
      ) : null}
    </Frame>
  );
}

const ROUTE_ITEMS = ROUTES.map((r) => ({ text: short(r), color: ROUTE_COLOR[r] }));

/** Chapter 2: requests per second by route. */
function RateScene({ copy, now }: { copy: Copy; now: number }) {
  return (
    <Frame copy={copy} scene="rate">
      <Swatches items={ROUTE_ITEMS} />
      {ROUTES.map((r) => (
        <path
          key={r}
          d={line(SERIES.rate[r], now, 50)}
          fill="none"
          stroke={ROUTE_COLOR[r]}
          strokeWidth={1.6}
        />
      ))}
      <Label x={X1} y={23} anchor="end" size={8} mono>
        50/s
      </Label>
      {now >= LOAD_MS ? (
        <Outcome y={152} tone="on">
          {copy.rateOutcome}
        </Outcome>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: 5xx share by route, and summed over all routes. */
function ErrorsScene({ copy, now }: { copy: Copy; now: number }) {
  const max = 0.08;
  const r = READING.search_errors;
  return (
    <Frame copy={copy} scene="errors">
      <Swatches items={[...ROUTE_ITEMS, { text: copy.allRoutes, color: TROUBLE, dashed: true }]} />
      {ROUTES.map((route) => (
        <path
          key={route}
          d={line(SERIES.errorRatio[route], now, max)}
          fill="none"
          stroke={ROUTE_COLOR[route]}
          strokeWidth={1.6}
        />
      ))}
      <path
        d={line(SERIES.allErrorRatio, now, max)}
        fill="none"
        stroke={TROUBLE}
        strokeWidth={1.4}
        strokeDasharray="3 2"
      />
      <Label x={X1} y={23} anchor="end" size={8} mono>
        8%
      </Label>
      {now >= LOAD_MS ? (
        <Outcome y={152} tone="fail">
          {copy.errorsOutcome(pct(r.route["/api/search"].errorRatio), pct(r.allErrorRatio))}
        </Outcome>
      ) : null}
    </Frame>
  );
}

/** Chapter 4: p99 by route, and over all routes. */
function DurationScene({ copy, now }: { copy: Copy; now: number }) {
  const max = 0.4;
  const r = READING.cart_slow;
  return (
    <Frame copy={copy} scene="duration">
      <Swatches items={[...ROUTE_ITEMS, { text: copy.allRoutes, color: TROUBLE, dashed: true }]} />
      {ROUTES.map((route) => (
        <path
          key={route}
          d={line(SERIES.p99[route], now, max)}
          fill="none"
          stroke={ROUTE_COLOR[route]}
          strokeWidth={1.6}
        />
      ))}
      <path
        d={line(SERIES.allP99, now, max)}
        fill="none"
        stroke={TROUBLE}
        strokeWidth={1.4}
        strokeDasharray="3 2"
      />
      <Label x={X1} y={23} anchor="end" size={8} mono>
        400ms
      </Label>
      {now >= LOAD_MS ? (
        <Outcome y={152} tone="fail">
          {copy.durationOutcome(ms(r.route["/api/cart"].p99), ms(r.allP99))}
        </Outcome>
      ) : null}
    </Frame>
  );
}

/** Chapter 5: the checkout queue grows while checkout's own RED stays flat. */
function QueueScene({ copy, now }: { copy: Copy; now: number }) {
  const max = 150;
  const r = READING.workers_slow;
  const checkout = r.route["/api/checkout"];
  return (
    <Frame copy={copy} scene="queue">
      <Swatches
        items={[
          { text: copy.queueLabel, color: SATURATED },
          { text: `checkout p99`, color: ROUTE_COLOR["/api/checkout"] },
        ]}
      />
      <path d={line(SERIES.queue, now, max)} fill="none" stroke={SATURATED} strokeWidth={1.8} />
      <path
        d={line(SERIES.p99["/api/checkout"], now, 0.4)}
        fill="none"
        stroke={ROUTE_COLOR["/api/checkout"]}
        strokeWidth={1.6}
      />
      <Label x={X1} y={23} anchor="end" size={8} mono>
        150
      </Label>
      {now >= LOAD_MS ? (
        <g>
          <Outcome y={146} tone="block">
            {copy.queueOutcome(r.queue)}
          </Outcome>
          <Label x={X0} y={160} anchor="start" size={9} mono tone="on">
            {copy.redLine(
              String(Math.round(checkout.rate)),
              pct(checkout.errorRatio),
              ms(checkout.p99),
            )}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

/** One chapter's scene, replaying the recorded run from 20 s to 120 s. */
export function RedMethodScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const now = T0 + progress * (LOAD_MS - T0);
  if (scene === "cpu") return <CpuScene copy={copy} now={now} />;
  if (scene === "rate") return <RateScene copy={copy} now={now} />;
  if (scene === "errors") return <ErrorsScene copy={copy} now={now} />;
  if (scene === "duration") return <DurationScene copy={copy} now={now} />;
  return <QueueScene copy={copy} now={now} />;
}
