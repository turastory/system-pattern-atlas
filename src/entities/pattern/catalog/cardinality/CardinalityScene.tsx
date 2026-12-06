import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/cardinality/copy";
import {
  BASE,
  type CardinalityRun,
  CLASSIC,
  ENV,
  LIMIT,
  NATIVE,
  RAW,
  ROUTES,
  SAMPLE_LIMIT,
  SCENE_TIMING,
  type SceneId,
  STATUSES,
  TEMPLATE,
  USERS,
} from "@/entities/pattern/catalog/cardinality/simulation";
import {
  BAD,
  count,
  IDLE,
  logX,
  mb,
  ms,
  msOf,
  OK,
  WARN,
} from "@/entities/pattern/catalog/cardinality/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { PAPER, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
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

/** Chapter 1: the 3 x 2 label combinations, one series each. */
function SeriesScene({ copy, progress }: { copy: Copy; progress: number }) {
  const colX = [124, 236];
  const rowY = (index: number) => 50 + index * 22;
  const cells = ROUTES.length * STATUSES.length;
  const shown = Math.floor(progress * (cells + 1));
  return (
    <Frame copy={copy} scene="series" height={150}>
      {STATUSES.map((status, c) => (
        <Label key={status} x={colX[c]! + 50} y={30} size={9.5} mono tone="on">
          {`status=${status}`}
        </Label>
      ))}
      {ROUTES.map((route, r) => (
        <g key={route}>
          <Label x={X0} y={rowY(r)} anchor="start" size={9.5} mono tone="on">
            {`route=${route}`}
          </Label>
          {STATUSES.map((status, c) => {
            const index = r * STATUSES.length + c;
            const isOn = index < shown;
            return (
              <g key={status}>
                <rect
                  x={colX[c]}
                  y={rowY(r) - 8}
                  width={100}
                  height={16}
                  rx={3}
                  fill={isOn ? OK : PAPER}
                  opacity={isOn ? 0.85 : 1}
                  stroke={isOn ? "none" : IDLE}
                  strokeWidth={0.6}
                />
                {isOn ? (
                  <Label x={colX[c]! + 50} y={rowY(r)} size={8.5} mono weight={700} tone="on">
                    {`series ${index + 1}`}
                  </Label>
                ) : null}
              </g>
            );
          })}
        </g>
      ))}
      {progress >= 1 ? (
        <Label x={X0} y={136} anchor="start" size={9.5} mono weight={700} tone="probe">
          {copy.seriesOutcome(BASE.requestsSeries)}
        </Label>
      ) : null}
    </Frame>
  );
}

const BAR_X0 = 124;
const BAR_X1 = 214;
/** Left edge of the line under a bar, which has the full width for the costs. */
const NOTE_X = 100;
const ROW = 34;

/** One run as a row: label, series on a log bar, and the costs underneath. */
function RunRow({
  copy,
  y,
  label,
  run,
  tone,
  color,
  isShown,
}: {
  copy: Copy;
  y: number;
  label: string;
  run: CardinalityRun;
  tone: Tone;
  color: string;
  isShown: boolean;
}) {
  const barEnd = logX(run.headSeries, 100, 1_000_000, BAR_X0, BAR_X1);
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      <rect
        x={BAR_X0}
        y={y - 5}
        width={BAR_X1 - BAR_X0}
        height={10}
        fill={PAPER}
        stroke={WIRE}
        strokeWidth={0.5}
      />
      {isShown ? (
        <g>
          <rect x={BAR_X0} y={y - 5} width={barEnd - BAR_X0} height={10} fill={color} />
          <Label x={BAR_X1 + 6} y={y} anchor="start" size={9.5} mono weight={700} tone={tone}>
            {copy.series(count(run.headSeries))}
          </Label>
          <Label x={NOTE_X} y={y + 13} anchor="start" size={8.5} mono>
            {run.p99QueryMs === null
              ? copy.costs(mb(run.promRssBytes), msOf(run.scrapeS), ms(run.queryMs))
              : copy.costsP99(mb(run.promRssBytes), msOf(run.scrapeS), ms(run.p99QueryMs))}
          </Label>
        </g>
      ) : null}
    </g>
  );
}

/** Chapter 2: series, memory, scrape and query time as user_id values grow. */
function ExplodeScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [{ n: 0, ...BASE }, ...USERS];
  return (
    <Frame copy={copy} scene="explode" height={30 + rows.length * ROW}>
      {rows.map((run, index) => (
        <RunRow
          key={run.run}
          copy={copy}
          y={32 + index * ROW}
          label={copy.users(count(run.n))}
          run={run}
          tone={run.n >= 10_000 ? "fail" : "on"}
          color={run.n >= 10_000 ? BAD : OK}
          isShown={progress >= index / rows.length}
        />
      ))}
    </Frame>
  );
}

/** Chapter 3: the same 10,000 ids with a classic and with a native histogram. */
function HistogramScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    {
      label: copy.rows.counter,
      run: USERS.find((u) => u.n === 10_000)!,
      color: OK,
      tone: "on" as const,
    },
    {
      label: copy.rows.classic,
      run: CLASSIC.find((c) => c.n === 10_000)!,
      color: BAD,
      tone: "fail" as const,
    },
    {
      label: copy.rows.native,
      run: NATIVE.find((c) => c.n === 10_000)!,
      color: WARN,
      tone: "block" as const,
    },
  ];
  return (
    <Frame copy={copy} scene="histogram" height={30 + rows.length * ROW}>
      {rows.map((row, index) => (
        <RunRow
          key={row.label}
          copy={copy}
          y={32 + index * ROW}
          label={row.label}
          run={row.run}
          tone={row.tone}
          color={row.color}
          isShown={progress >= index / rows.length}
        />
      ))}
    </Frame>
  );
}

/** Chapter 4: the raw path against the route template, same 10,000 paths. */
function TemplateScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    { label: copy.rows.raw, example: copy.rawExample, run: RAW, color: BAD, tone: "fail" as const },
    {
      label: copy.rows.template,
      example: copy.templateExample,
      run: TEMPLATE,
      color: OK,
      tone: "probe" as const,
    },
  ];
  return (
    <Frame copy={copy} scene="template" height={30 + rows.length * (ROW + 12)}>
      {rows.map((row, index) => {
        const y = 32 + index * (ROW + 12);
        return (
          <g key={row.label}>
            <RunRow
              copy={copy}
              y={y}
              label={row.label}
              run={row.run}
              tone={row.tone}
              color={row.color}
              isShown={progress >= index / rows.length}
            />
            {progress >= index / rows.length ? (
              <Label x={NOTE_X} y={y + 25} anchor="start" size={8.5} mono tone={row.tone}>
                {row.example}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Frame>
  );
}

/** Chapter 5: every scrape over sample_limit fails, so nothing from the app is stored. */
function LimitScene({ copy, progress }: { copy: Copy; progress: number }) {
  const scrapes = LIMIT.exceeded;
  const x = (i: number) => X0 + 10 + (i / Math.max(1, scrapes - 1)) * (X1 - X0 - 20);
  const shown = Math.floor(progress * scrapes);
  return (
    <Frame copy={copy} scene="limit" height={142}>
      <line x1={X0} x2={X1} y1={48} y2={48} stroke={WIRE} strokeWidth={0.8} />
      <Label x={X0} y={30} anchor="start" size={9} mono tone="on">
        {copy.scrape}
      </Label>
      {Array.from({ length: scrapes }, (_, i) =>
        i < shown ? (
          <g key={i}>
            <line x1={x(i) - 3} x2={x(i) + 3} y1={45} y2={51} stroke={BAD} strokeWidth={1.4} />
            <line x1={x(i) - 3} x2={x(i) + 3} y1={51} y2={45} stroke={BAD} strokeWidth={1.4} />
          </g>
        ) : null,
      )}
      {[0, ENV.scrapeS].map((s, i) => (
        <Label key={s} x={i === 0 ? X0 + 10 : X1 - 10} y={62} size={8.5} mono>
          {copy.axis(s)}
        </Label>
      ))}
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={88} anchor="start" size={9.5} mono weight={700} tone="fail">
            {copy.limitOutcome(count(LIMIT.samplesScraped), count(SAMPLE_LIMIT))}
          </Label>
          <Label x={X0} y={106} anchor="start" size={9.5} mono weight={700} tone="fail">
            {copy.limitStored(LIMIT.requestsSeries, LIMIT.up)}
          </Label>
          <Label x={X0} y={124} anchor="start" size={9} mono>
            {copy.limitHead(count(LIMIT.headSeries), count(BASE.headSeries))}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function CardinalityScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "series") return <SeriesScene copy={copy} progress={progress} />;
  if (scene === "explode") return <ExplodeScene copy={copy} progress={progress} />;
  if (scene === "histogram") return <HistogramScene copy={copy} progress={progress} />;
  if (scene === "template") return <TemplateScene copy={copy} progress={progress} />;
  return <LimitScene copy={copy} progress={progress} />;
}
