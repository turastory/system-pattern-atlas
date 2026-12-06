import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/n-plus-one/copy";
import {
  LANE_SCENES,
  MANY,
  num,
  RTT_BARS,
  RUN,
  SCENE_TIMING,
  STATEMENTS,
  queries,
  type SceneId,
} from "@/entities/pattern/catalog/n-plus-one/simulation";
import {
  barWidth,
  bytesLabel,
  durationLabel,
  queryColor,
  timeX,
} from "@/entities/pattern/catalog/n-plus-one/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

function duration(ms: number, copy: Copy): string {
  const label = durationLabel(ms);
  return `${label.value}${copy.unit[label.unit]}`;
}

/** Lanes of queries on one connection over time, cut at the scene's axis. */
function LanesScene({
  id,
  copy,
  progress,
  top = 46,
  height,
  children,
}: {
  id: "lazy" | "join" | "preload";
  copy: Copy;
  progress: number;
  top?: number;
  height?: number;
  children?: ReactNode;
}) {
  const scene = LANE_SCENES[id];
  const now = progress * scene.endMs;
  const axisY = top + scene.lanes.length * 46 - 14;
  const x = (at: number) => timeX(scene.endMs, at, X0, X1);
  return (
    <Diagram width={WIDTH} height={height ?? axisY + 22} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[id]}
      </Label>
      {scene.lanes.map((lane, index) => {
        const y = top + index * 46;
        return (
          <g key={lane.run}>
            <Label x={X0} y={y - 12} anchor="start" size={10} weight={650}>
              {copy.lanes[id][index]}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y - 12}
                anchor="end"
                size={9.5}
                mono
                tone={lane.total > 2 ? "block" : "probe"}
              >
                {`${copy.queries(lane.total)}, ${duration(lane.elapsedMs, copy)}`}
              </Label>
            ) : null}
            <line x1={X0} x2={X1} y1={y + 5} y2={y + 5} stroke={WIRE} />
            {lane.queries.map((query, queryIndex) => {
              if (query.start >= scene.endMs || query.start > now) return null;
              const to = Math.min(query.to, now);
              return (
                <rect
                  key={queryIndex}
                  x={x(query.start)}
                  y={y}
                  width={Math.max(0.8, x(to) - x(query.start) - 0.6)}
                  height={10}
                  fill={query.to <= now ? queryColor(lane.total > 2) : FAINT}
                />
              );
            })}
          </g>
        );
      })}
      {progress < 1 ? (
        <line x1={x(now)} x2={x(now)} y1={axisY - 6} y2={axisY} stroke={FAINT} strokeWidth={1.6} />
      ) : null}
      <line x1={X0} x2={X1} y1={axisY} y2={axisY} stroke={WIRE} />
      <Label x={X0} y={axisY + 10} size={9} mono anchor="start">
        0
      </Label>
      <Label x={X1} y={axisY + 10} size={9} mono anchor="end">
        {duration(scene.endMs, copy)}
      </Label>
      {children}
    </Diagram>
  );
}

const BAR_W = 230;
const RTT_MAX = Math.max(...RTT_BARS.map((bar) => bar.elapsedMs));

/** Chapter 2: the same loop for 10, 100 and 500 posts, with a longer round trip. */
function RttScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * RTT_MAX;
  return (
    <Diagram width={WIDTH} height={160} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.rtt}
      </Label>
      {RTT_BARS.map((bar, index) => {
        const y = 34 + index * 42;
        const isDone = now >= bar.elapsedMs;
        return (
          <g key={bar.run}>
            <Label x={X0} y={y} anchor="start" size={10} weight={650}>
              {copy.posts(bar.posts)}
            </Label>
            <Label x={X0 + 70} y={y} anchor="start" size={9} mono>
              {copy.queries(bar.queries)}
            </Label>
            <rect x={X0} y={y + 8} width={BAR_W} height={10} fill="none" stroke={WIRE} />
            <rect
              x={X0}
              y={y + 8}
              width={barWidth(Math.min(bar.elapsedMs, now), RTT_MAX, BAR_W)}
              height={10}
              fill={isDone ? queryColor(true) : FAINT}
            />
            {isDone ? (
              <Label x={X1} y={y + 13} anchor="end" size={11} mono weight={700} tone="block">
                {duration(bar.elapsedMs, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const STAT_QUERIES = queries(RUN.stat);
const STAT_END = num(RUN.stat, "elapsed_ms");

/** Chapter 3: pg_stat_statements counting the per-post query while the loop runs. */
function StatScene({ copy, progress }: { copy: Copy; progress: number }) {
  const now = progress * STAT_END;
  const done = STAT_QUERIES.filter((query) => query.to <= now).length;
  const maxCalls = Math.max(...STATEMENTS.map((s) => s.calls));
  // The first query of the run is the page; every one after it is the per-post lookup.
  const callsNow = (statement: (typeof STATEMENTS)[number]) =>
    statement.calls === 1 ? Math.min(1, done) : Math.max(0, Math.min(statement.calls, done - 1));
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.stat}
      </Label>
      <Label x={X1} y={30} anchor="end" size={9} mono>
        {copy.calls}
      </Label>
      {STATEMENTS.map((statement, index) => {
        const y = 46 + index * 36;
        const calls = callsNow(statement);
        const isPerItem = statement.calls > 1;
        return (
          <g key={statement.query}>
            <Label x={X0} y={y} anchor="start" size={8.6} mono tone="on">
              {statement.query.length > 52 ? `${statement.query.slice(0, 51)}…` : statement.query}
            </Label>
            <rect x={X0} y={y + 8} width={BAR_W + 40} height={8} fill="none" stroke={WIRE} />
            <rect
              x={X0}
              y={y + 8}
              width={barWidth(calls, maxCalls, BAR_W + 40, calls > 0 ? 1.5 : 0)}
              height={8}
              fill={calls > 0 ? queryColor(isPerItem) : FAINT}
            />
            <Label
              x={X1}
              y={y + 12}
              anchor="end"
              size={11}
              mono
              weight={700}
              tone={isPerItem ? "block" : "probe"}
            >
              {String(calls)}
            </Label>
          </g>
        );
      })}
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={124} anchor="start" size={9.5} mono tone="on">
            {copy.meanExec(`${STATEMENTS[0]!.meanExecMs}${copy.unit.ms}`)}
          </Label>
          <Label x={X0} y={138} anchor="start" size={9.5} mono tone="block">
            {copy.client(duration(STAT_END, copy))}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const MANY_MAX = MANY.join.bytes;

/** Chapter 5: one JOIN against two queries, then the bytes of the has-many runs. */
function PreloadScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    { label: copy.manyRows[0], bytes: MANY.join.bytes },
    { label: copy.manyRows[1], bytes: MANY.preload.bytes },
  ];
  return (
    <LanesScene id="preload" copy={copy} progress={progress} height={248}>
      <Label x={X0} y={160} anchor="start" size={10.5} mono>
        {copy.many}
      </Label>
      {rows.map((row, index) => {
        const y = 182 + index * 30;
        return (
          <g key={row.label}>
            <Label x={X0} y={y} anchor="start" size={10} weight={650}>
              {row.label}
            </Label>
            <rect
              x={X0}
              y={y + 7}
              width={barWidth(row.bytes * progress, MANY_MAX, BAR_W)}
              height={9}
              fill={progress >= 1 ? queryColor(index === 0) : FAINT}
            />
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y + 11}
                anchor="end"
                size={11}
                mono
                weight={700}
                tone={index === 0 ? "block" : "probe"}
              >
                {bytesLabel(row.bytes)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </LanesScene>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function NPlusOneScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "rtt") return <RttScene copy={copy} progress={progress} />;
  if (scene === "stat") return <StatScene copy={copy} progress={progress} />;
  if (scene === "preload") return <PreloadScene copy={copy} progress={progress} />;
  return <LanesScene id={scene} copy={copy} progress={progress} />;
}
