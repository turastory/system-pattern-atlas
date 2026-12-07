import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/error-budget/copy";
import {
  BUDGET,
  DECISIONS,
  END_S,
  EXHAUSTED,
  INCIDENTS,
  LEDGER,
  SCENE_TIMING,
  type SceneId,
  SECONDS,
  SO_FAR,
  SPENT,
  TABLE,
  WINDOW,
} from "@/entities/pattern/catalog/error-budget/simulation";
import {
  axisX,
  BAND,
  GUIDE,
  HELD,
  minutes,
  OVER,
  pct0,
  TRAFFIC_FILL,
  WITHIN,
} from "@/entities/pattern/catalog/error-budget/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const PLOT0 = 70;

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
const budgetText = BUDGET.requests.toFixed(0);

function Bands({ top, bottom }: { top: number; bottom: number }) {
  return (
    <g>
      {INCIDENTS.map((incident) => {
        const [a, b] = WINDOW[incident];
        return (
          <rect
            key={incident}
            x={xs(a)}
            y={top}
            width={Math.max(2, xs(b) - xs(a))}
            height={bottom - top}
            fill={BAND}
          />
        );
      })}
    </g>
  );
}

function TimeMarks({ copy, marks, y }: { copy: Copy; marks: readonly number[]; y: number }) {
  return (
    <g>
      {marks.map((s) => (
        <Label
          key={s}
          x={xs(s)}
          y={y}
          size={8.5}
          mono
          anchor={s >= END_S ? "end" : s <= 0 ? "start" : "middle"}
        >
          {copy.axisS(s)}
        </Label>
      ))}
    </g>
  );
}

/** Chapter 1: the budget a 30-day window allows at three objectives, and this run's budget. */
function BudgetScene({ copy, progress }: { copy: Copy; progress: number }) {
  const top = 34;
  const RH = 24;
  const B0 = 120;
  const B1 = 300;
  const max = TABLE[0]!.minutes;
  return (
    <Frame copy={copy} scene="budget" height={top + TABLE.length * RH + 40}>
      <Label x={X0} y={top - 10} anchor="start" size={9} mono tone="on">
        {copy.perMonth}
      </Label>
      {TABLE.map((row, i) => {
        const y = top + i * RH;
        const w = Math.max(1.5, (row.minutes / max) * (B1 - B0) * Math.min(1, progress * 1.6));
        return (
          <g key={row.objective}>
            <Label x={X0} y={y + 12} anchor="start" size={9.5} mono weight={700} tone="on">
              {`SLO ${Number((row.objective * 100).toFixed(2))}%`}
            </Label>
            <rect x={B0} y={y + 3} width={w} height={12} fill={OVER} opacity={0.75} />
            <Label x={B0 + w + 4} y={y + 12} anchor="start" size={9.5} mono weight={700}>
              {copy.minutesUnit(minutes(row.minutes))}
            </Label>
          </g>
        );
      })}
      {progress >= 1 ? (
        <Label
          x={X0}
          y={top + TABLE.length * RH + 22}
          anchor="start"
          size={9.5}
          mono
          weight={700}
          tone="probe"
        >
          {copy.runBudget(LEDGER.requests.eligible.toLocaleString("en-US"), budgetText)}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 2: traffic, and bad requests so far against the budget. */
function SpendScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * END_S;
  const tTop = 24;
  const tH = 22;
  const top = 62;
  const H = 90;
  const max = 360;
  const y = (v: number) => top + H - Math.min(1, v / max) * H;
  const shown = SO_FAR.filter((p) => p.s <= now);
  const exhausted = EXHAUSTED.requests + 1;
  return (
    <Frame copy={copy} scene="spend" height={top + H + 52}>
      <Bands top={tTop} bottom={top + H} />
      <Label x={X0} y={tTop + 12} anchor="start" size={8.5} mono tone="on">
        {copy.traffic}
      </Label>
      {SECONDS.map((w, s) =>
        s < now ? (
          <rect
            key={s}
            x={xs(s)}
            y={tTop + tH - (w.requests / 200) * tH}
            width={xs(1) - xs(0) + 0.2}
            height={(w.requests / 200) * tH}
            fill={TRAFFIC_FILL}
          />
        ) : null,
      )}
      <Label x={X0} y={top + 10} anchor="start" size={8.5} mono tone="on">
        {copy.badSoFar}
      </Label>
      <line x1={PLOT0} x2={X1} y1={top + H} y2={top + H} stroke={WIRE} strokeWidth={0.6} />
      <line
        x1={PLOT0}
        x2={X1}
        y1={y(BUDGET.requests)}
        y2={y(BUDGET.requests)}
        stroke={GUIDE}
        strokeWidth={0.9}
        strokeDasharray="3 2"
      />
      <Label x={X0} y={y(BUDGET.requests) + 3} anchor="start" size={8.5} mono>
        {copy.budgetLine(budgetText)}
      </Label>
      {shown.slice(1).map((p, i) => (
        <line
          key={p.s}
          x1={xs(shown[i]!.s)}
          x2={xs(p.s)}
          y1={y(shown[i]!.bad)}
          y2={y(p.bad)}
          stroke={p.bad > BUDGET.requests ? OVER : WITHIN}
          strokeWidth={1.6}
        />
      ))}
      {INCIDENTS.map((incident) => {
        const [a, b] = WINDOW[incident];
        if (now < a) return null;
        const share = SPENT[incident].bad / BUDGET.requests;
        // The peak and partial incidents are 20 s apart: one label ends left of its band, the
        // other starts right of it.
        const isLeft = incident === "peak";
        return (
          <Label
            key={incident}
            x={isLeft ? xs(a) - 3 : xs(b) + 3}
            y={top + H + 14}
            anchor={isLeft ? "end" : "start"}
            size={8.5}
            mono
            weight={700}
            tone={SPENT[incident].isPostmortem ? "fail" : "on"}
          >
            {`+${SPENT[incident].bad} ${pct0(share)}`}
          </Label>
        );
      })}
      {now >= exhausted ? (
        <Label
          x={X1}
          y={y(BUDGET.requests) + 12}
          anchor="end"
          size={9}
          mono
          weight={700}
          tone="fail"
        >
          {copy.exhaustedAt(exhausted)}
        </Label>
      ) : null}
      <TimeMarks copy={copy} marks={[0, 100, 200, END_S]} y={top + H + 36} />
    </Frame>
  );
}

/** Chapter 3: each incident's use of the budget, counted in requests and in 1 s windows. */
function CountScene({ copy, progress }: { copy: Copy; progress: number }) {
  const C0 = 110;
  const CW = 78;
  const top = 46;
  const RH = 30;
  const shown = Math.floor(progress * (INCIDENTS.length + 1));
  const rows = [
    {
      label: copy.byRequests,
      cell: (incident: (typeof INCIDENTS)[number]) => {
        const share = SPENT[incident].bad / BUDGET.requests;
        return { text: copy.requestsCell(SPENT[incident].bad, pct0(share)), isOver: share > 0.2 };
      },
    },
    {
      label: copy.byWindows,
      cell: (incident: (typeof INCIDENTS)[number]) => {
        const share = SPENT[incident].badWindows / BUDGET.windows;
        return {
          text: copy.windowsCell(SPENT[incident].badWindows, pct0(share)),
          isOver: share > 0.2,
        };
      },
    },
  ];
  return (
    <Frame copy={copy} scene="count" height={top + rows.length * RH + 34}>
      {INCIDENTS.map((incident, j) => (
        <Label
          key={incident}
          x={C0 + j * CW + CW / 2}
          y={top - 18}
          size={8.5}
          mono
          weight={700}
          tone="on"
        >
          {copy.incident[incident]}
        </Label>
      ))}
      {rows.map((row, i) => {
        const y = top + i * RH;
        return (
          <g key={row.label}>
            <Label x={X0} y={y + 4} anchor="start" size={9} mono weight={700} tone="on">
              {row.label}
            </Label>
            {INCIDENTS.map((incident, j) => {
              if (j >= shown) return null;
              const cell = row.cell(incident);
              return (
                <g key={incident}>
                  <rect
                    x={C0 + j * CW + 3}
                    y={y - 11}
                    width={CW - 6}
                    height={22}
                    rx={2}
                    fill={cell.isOver ? STATE.fail.soft : "#f3f4f6"}
                  />
                  <Label
                    x={C0 + j * CW + CW / 2}
                    y={y + 4}
                    size={9}
                    mono
                    weight={700}
                    tone={cell.isOver ? "fail" : "on"}
                  >
                    {cell.text}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
      {progress >= 1 ? (
        <Label x={X0} y={top + rows.length * RH + 14} anchor="start" size={9} mono tone="on">
          {copy.budgets(budgetText, BUDGET.windows)}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 4: change requests decided on the budget so far; postmortems over 20%. */
function PolicyScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * END_S;
  const top = 30;
  const H = 44;
  const lane = top + H + 30;
  const max = 360;
  const y = (v: number) => top + H - Math.min(1, v / max) * H;
  const exhausted = EXHAUSTED.requests + 1;
  const shown = SO_FAR.filter((p) => p.s <= now);
  return (
    <Frame copy={copy} scene="policy" height={lane + 62}>
      <Bands top={top} bottom={lane + 5} />
      {now >= exhausted ? (
        <rect
          x={xs(exhausted)}
          y={lane - 10}
          width={X1 - xs(exhausted)}
          height={16}
          fill={STATE.block.soft}
        />
      ) : null}
      <line
        x1={PLOT0}
        x2={X1}
        y1={y(BUDGET.requests)}
        y2={y(BUDGET.requests)}
        stroke={GUIDE}
        strokeWidth={0.9}
        strokeDasharray="3 2"
      />
      <Label x={X0} y={y(BUDGET.requests) + 3} anchor="start" size={8.5} mono>
        {copy.budgetLine(budgetText)}
      </Label>
      {shown.slice(1).map((p, i) => (
        <line
          key={p.s}
          x1={xs(shown[i]!.s)}
          x2={xs(p.s)}
          y1={y(shown[i]!.bad)}
          y2={y(p.bad)}
          stroke={p.bad > BUDGET.requests ? OVER : WITHIN}
          strokeWidth={1.4}
        />
      ))}
      {INCIDENTS.filter((incident) => SPENT[incident].isPostmortem).map((incident) =>
        now >= WINDOW[incident][1] ? (
          <Label
            key={incident}
            x={incident === "peak" ? xs(WINDOW[incident][0]) - 2 : xs(WINDOW[incident][1]) + 2}
            y={top - 7}
            anchor={incident === "peak" ? "end" : "start"}
            size={8}
            mono
            weight={700}
            tone="fail"
          >
            {copy.postmortem}
          </Label>
        ) : null,
      )}
      <line x1={PLOT0} x2={X1} y1={lane} y2={lane} stroke={WIRE} strokeWidth={0.6} />
      {DECISIONS.map((d) =>
        now >= d.s ? (
          <g key={d.s}>
            <circle
              cx={xs(d.s)}
              cy={lane}
              r={5}
              fill={d.isAllowed ? WITHIN : "#ffffff"}
              stroke={d.isAllowed ? WITHIN : HELD}
              strokeWidth={1.4}
            />
            <Label x={xs(d.s)} y={lane + 18} size={8} mono weight={700}>
              {copy.change[d.change]}
            </Label>
            <Label x={xs(d.s)} y={lane + 29} size={7.5} mono tone={d.isAllowed ? "probe" : "block"}>
              {d.isAllowed ? copy.shipped : copy.held}
            </Label>
          </g>
        ) : null,
      )}
      {progress >= 1 ? (
        <Label x={X0} y={lane + 48} anchor="start" size={9} mono weight={700} tone="block">
          {`${copy.exhaustedAt(exhausted)}, ${copy.freeze}`}
        </Label>
      ) : null}
    </Frame>
  );
}

/** One chapter's scene, looping its view of the recorded run. */
export function ErrorBudgetScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "budget") return <BudgetScene copy={copy} progress={progress} />;
  if (scene === "spend") return <SpendScene copy={copy} progress={progress} />;
  if (scene === "count") return <CountScene copy={copy} progress={progress} />;
  return <PolicyScene copy={copy} progress={progress} />;
}
