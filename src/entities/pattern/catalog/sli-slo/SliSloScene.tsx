import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/sli-slo/copy";
import {
  APP_CUMULATIVE,
  AVAILABILITY,
  BAD_PER_SECOND,
  END_S,
  FAULT,
  LATENCY,
  LATENCY_THRESHOLD,
  MISSED,
  MODEL,
  P99,
  PLACES,
  SCENE_TIMING,
  type SceneId,
  SO_FAR,
  WINDOW_SLI,
  WINDOWS,
} from "@/entities/pattern/catalog/sli-slo/simulation";
import {
  axisX,
  BAND,
  count,
  GUIDE,
  MET,
  MISSED_COLOR,
  ms1,
  pct,
} from "@/entities/pattern/catalog/sli-slo/stage";
import { ratio } from "@/snippets/sli-slo/sli";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const PLOT0 = 76;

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

const xs = (s: number) => axisX(s, 0, END_S, PLOT0, X1);

function TimeMarks({ copy, marks, y }: { copy: Copy; marks: readonly number[]; y: number }) {
  return (
    <g>
      {marks.map((s) => (
        <Label key={s} x={xs(s)} y={y} size={8.5} mono anchor={s >= END_S ? "end" : "middle"}>
          {copy.axisS(s)}
        </Label>
      ))}
    </g>
  );
}

function Band({ from, to, top, bottom }: Record<"from" | "to" | "top" | "bottom", number>) {
  return <rect x={xs(from)} y={top} width={xs(to) - xs(from)} height={bottom - top} fill={BAND} />;
}

/** Chapter 1: the service's counters climb; good over valid is the availability SLI. */
function AvailabilityScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * END_S;
  const top = 26;
  const h = 26;
  const at = APP_CUMULATIVE.filter((p) => p.s <= Math.max(1, now)).at(-1)!;
  const good = at.valid - at.bad;
  const rows = [
    { label: copy.valid, value: count(at.valid) },
    { label: copy.good, value: count(good) },
  ];
  return (
    <Frame copy={copy} scene="availability" height={top + h + 96}>
      <Band from={FAULT.errors[0]} to={FAULT.errors[1]} top={top} bottom={top + h} />
      <line x1={PLOT0} x2={X1} y1={top + h} y2={top + h} stroke={WIRE} strokeWidth={0.6} />
      <Label x={X0} y={top + h - 8} anchor="start" size={9} mono tone="fail">
        {copy.bad}
      </Label>
      {BAD_PER_SECOND.app.map((bad, s) =>
        bad > 0 && s < now ? (
          <line
            key={s}
            x1={xs(s + 0.5)}
            x2={xs(s + 0.5)}
            y1={top + h}
            y2={top + h - 9 * bad}
            stroke={MISSED_COLOR}
            strokeWidth={1}
          />
        ) : null,
      )}
      <line
        x1={xs(now)}
        x2={xs(now)}
        y1={top - 2}
        y2={top + h}
        stroke={GUIDE}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      <TimeMarks copy={copy} marks={[...FAULT.errors, END_S]} y={top + h + 11} />
      {rows.map((row, i) => (
        <g key={row.label}>
          <Label x={X0} y={top + h + 34 + i * 18} anchor="start" size={9.5} mono tone="on">
            {row.label}
          </Label>
          <Label x={PLOT0 + 90} y={top + h + 34 + i * 18} anchor="end" size={10} mono weight={700}>
            {row.value}
          </Label>
        </g>
      ))}
      <line
        x1={X0}
        x2={PLOT0 + 90}
        y1={top + h + 58}
        y2={top + h + 58}
        stroke={WIRE}
        strokeWidth={0.6}
      />
      <Label x={X0} y={top + h + 74} anchor="start" size={9.5} mono tone="on">
        {`${copy.sli} = ${copy.good} / ${copy.valid}`}
      </Label>
      <Label
        x={PLOT0 + 170}
        y={top + h + 74}
        anchor="start"
        size={12}
        mono
        weight={700}
        tone="probe"
      >
        {pct(ratio({ good, valid: at.valid }), 3)}
      </Label>
    </Frame>
  );
}

/** Chapter 2: the p99 of each 10 s window against the share of requests within 100 ms. */
function LatencyScene({ copy, progress }: { copy: Copy; progress: number }) {
  const top = 26;
  const H = 96;
  const max = 0.2;
  const y = (v: number) => top + H - Math.min(1, v / max) * H;
  const shown = Math.floor(progress * WINDOWS.length);
  const barW = ((X1 - PLOT0) / END_S) * 10 - 2;
  const lines = [
    { text: copy.p99Mean(ms1(P99.meanOfWindows)), tone: "fail" },
    { text: copy.p99Run(ms1(P99.run)), tone: "on" },
    { text: copy.latencySli(pct(ratio(LATENCY.app))), tone: "probe" },
  ] as const;
  return (
    <Frame copy={copy} scene="latency" height={top + H + 74}>
      <Band from={FAULT.slow[0]} to={FAULT.slow[1]} top={top} bottom={top + H} />
      <Label x={PLOT0 - 6} y={y(0.2) + 3} anchor="end" size={8} mono>
        {copy.axisMs(200)}
      </Label>
      <line x1={PLOT0} x2={X1} y1={top + H} y2={top + H} stroke={WIRE} strokeWidth={0.6} />
      {WINDOWS.slice(0, shown).map((w) => (
        <rect
          key={w.s}
          x={xs(w.s - 10) + 1}
          y={y(w.p99)}
          width={barW}
          height={top + H - y(w.p99)}
          fill={w.p99 > LATENCY_THRESHOLD ? MISSED_COLOR : MET}
          opacity={0.85}
        />
      ))}
      <line
        x1={PLOT0}
        x2={X1}
        y1={y(LATENCY_THRESHOLD)}
        y2={y(LATENCY_THRESHOLD)}
        stroke={GUIDE}
        strokeWidth={0.9}
        strokeDasharray="3 2"
      />
      <Label x={X0} y={y(LATENCY_THRESHOLD) + 3} anchor="start" size={8.5} mono>
        {copy.threshold}
      </Label>
      <TimeMarks copy={copy} marks={[...FAULT.slow, END_S]} y={top + H + 11} />
      {progress >= 1
        ? lines.map((line, i) => (
            <Label
              key={line.text}
              x={X0}
              y={top + H + 32 + i * 15}
              anchor="start"
              size={9.5}
              mono
              weight={700}
              tone={line.tone}
            >
              {line.text}
            </Label>
          ))
        : null}
    </Frame>
  );
}

/** The availability SLI so far as a line, red under `objective`. */
function SoFarLine({
  points,
  now,
  y,
  objective,
  width = 1.5,
}: {
  points: readonly { s: number; v: number }[];
  now: number;
  y: (v: number) => number;
  objective: number;
  width?: number;
}) {
  const shown = points.filter((p) => p.s <= now);
  return (
    <g>
      {shown.slice(1).map((p, i) => (
        <line
          key={p.s}
          x1={xs(shown[i]!.s)}
          x2={xs(p.s)}
          y1={y(shown[i]!.v)}
          y2={y(p.v)}
          stroke={p.v < objective ? MISSED_COLOR : MET}
          strokeWidth={width}
        />
      ))}
    </g>
  );
}

/** Chapter 3: the SLI so far against 99% and 99.9%. */
function ObjectiveScene({ copy, progress }: { copy: Copy; progress: number }) {
  const top = 30;
  const H = 104;
  const lo = 0.99;
  const y = (v: number) => top + H - Math.min(1, Math.max(0, (v - lo) / (1 - lo))) * H;
  const now = progress * END_S;
  const final = ratio(AVAILABILITY.app);
  return (
    <Frame copy={copy} scene="objective" height={top + H + 46}>
      <Band from={FAULT.errors[0]} to={FAULT.errors[1]} top={top} bottom={top + H} />
      {[0.99, 0.999].map((v) => (
        <g key={v}>
          <line
            x1={PLOT0}
            x2={X1}
            y1={y(v)}
            y2={y(v)}
            stroke={GUIDE}
            strokeWidth={0.9}
            strokeDasharray="3 2"
          />
          <Label x={X0} y={y(v) + 3} anchor="start" size={8.5} mono>
            {copy.target(pct(v, 1))}
          </Label>
        </g>
      ))}
      {/* Under 99.9% the line is red: that target is missed so far. */}
      <SoFarLine points={SO_FAR.app} now={now} y={y} objective={0.999} width={1.8} />
      <TimeMarks copy={copy} marks={[...FAULT.errors, END_S]} y={top + H + 11} />
      {progress >= 1 ? (
        <Label x={X0} y={top + H + 32} anchor="start" size={10} mono weight={700} tone="fail">
          {copy.verdict(pct(final))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 4: bad requests per second at the client, nginx and the service. */
function VantageScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * END_S;
  const top = 30;
  const h = 24;
  const gap = 38;
  const bottom = top + 2 * gap + h;
  return (
    <Frame copy={copy} scene="vantage" height={bottom + 22}>
      <Band from={FAULT.errors[0]} to={FAULT.errors[1]} top={top - 4} bottom={bottom} />
      <Band from={FAULT.down[0]} to={FAULT.down[1]} top={top - 4} bottom={bottom} />
      {PLACES.map((place, i) => {
        const rowTop = top + i * gap;
        const sli = ratio(AVAILABILITY[place]);
        return (
          <g key={place}>
            <Label x={X0} y={rowTop + 9} anchor="start" size={9.5} mono weight={700} tone="on">
              {copy.place[place]}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X0}
                y={rowTop + 22}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={sli < 0.99 ? "fail" : "probe"}
              >
                {pct(sli)}
              </Label>
            ) : null}
            <line
              x1={PLOT0}
              x2={X1}
              y1={rowTop + h}
              y2={rowTop + h}
              stroke={WIRE}
              strokeWidth={0.6}
            />
            {BAD_PER_SECOND[place].map((bad, s) =>
              bad > 0 && s < now ? (
                <line
                  key={s}
                  x1={xs(s + 0.5)}
                  x2={xs(s + 0.5)}
                  y1={rowTop + h}
                  y2={rowTop + h - Math.max(3, Math.min(1, bad / 100) * h)}
                  stroke={MISSED_COLOR}
                  strokeWidth={1}
                />
              ) : null,
            )}
          </g>
        );
      })}
      <TimeMarks copy={copy} marks={[FAULT.errors[0], FAULT.down[0]]} y={bottom + 11} />
    </Frame>
  );
}

/** Chapter 5: the 60-day model, judged over a rolling 28-day window and calendar periods. */
function WindowScene({ copy, progress }: { copy: Copy; progress: number }) {
  const top = 32;
  const h = 40;
  const gap = 62;
  const lo = 0.9985;
  const P0 = 96;
  const x = (day: number) => axisX(day, 0, MODEL.days - 1, P0, X1);
  const shownDays = Math.floor(progress * MODEL.days);
  const rows = [
    { key: "rolling", label: copy.rolling, missed: MISSED.rolling },
    { key: "calendar", label: copy.calendar, missed: MISSED.calendar },
  ] as const;
  const bottom = top + gap + h;
  return (
    <Frame copy={copy} scene="window" height={bottom + 30}>
      <line
        x1={x(MODEL.calendarDays - 0.5)}
        x2={x(MODEL.calendarDays - 0.5)}
        y1={top - 6}
        y2={bottom}
        stroke={WIRE}
        strokeWidth={0.8}
      />
      {Object.keys(MODEL.incidents).map((day) => (
        <path
          key={day}
          d={`M ${x(Number(day))} ${top - 2} l -3.5 -6 h 7 z`}
          fill={STATE.fail.strong}
        />
      ))}
      {rows.map((row, i) => {
        const rowTop = top + i * gap;
        const y = (v: number) => rowTop + h - Math.min(1, Math.max(0, (v - lo) / (1 - lo))) * h;
        const pts = WINDOW_SLI.slice(0, shownDays);
        const first = row.missed[0];
        const last = row.missed.at(-1);
        return (
          <g key={row.key}>
            <Label x={X0} y={rowTop + 9} anchor="start" size={9} mono weight={700} tone="on">
              {row.label}
            </Label>
            <line
              x1={P0}
              x2={X1}
              y1={y(MODEL.objective)}
              y2={y(MODEL.objective)}
              stroke={GUIDE}
              strokeWidth={0.9}
              strokeDasharray="3 2"
            />
            <Label x={X0} y={y(MODEL.objective) + 3} anchor="start" size={8} mono>
              99.9%
            </Label>
            {pts.slice(1).map((p, k) => (
              <line
                key={p.day}
                x1={x(pts[k]!.day)}
                x2={x(p.day)}
                y1={y(pts[k]![row.key])}
                y2={y(p[row.key])}
                stroke={p[row.key] < MODEL.objective ? MISSED_COLOR : MET}
                strokeWidth={1.6}
              />
            ))}
            {progress >= 1 ? (
              <Label
                x={X1}
                y={rowTop + h + 12}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={first === undefined ? "probe" : "fail"}
              >
                {first === undefined
                  ? copy.neverMissed
                  : copy.missedDays(first + 1, (last ?? first) + 1)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {[1, MODEL.calendarDays + 1, MODEL.days].map((d) => (
        <Label
          key={d}
          x={x(d - 1)}
          y={bottom + 24}
          size={8.5}
          mono
          anchor={d === 1 ? "start" : d === MODEL.days ? "end" : "middle"}
        >
          {copy.axisDay(d)}
        </Label>
      ))}
    </Frame>
  );
}

/** One chapter's scene, looping its view of the recorded run or the model. */
export function SliSloScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "availability") return <AvailabilityScene copy={copy} progress={progress} />;
  if (scene === "latency") return <LatencyScene copy={copy} progress={progress} />;
  if (scene === "objective") return <ObjectiveScene copy={copy} progress={progress} />;
  if (scene === "vantage") return <VantageScene copy={copy} progress={progress} />;
  return <WindowScene copy={copy} progress={progress} />;
}
