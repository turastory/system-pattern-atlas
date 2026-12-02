import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/cache-stampede/copy";
import {
  TICK_MS,
  type CacheStampedeSimulation,
} from "@/entities/pattern/catalog/cache-stampede/simulation";
import {
  freshShare,
  laneDots,
  latestBurst,
  oldestWaitMs,
  queryTone,
  recentRate,
  Replay,
} from "@/entities/pattern/catalog/cache-stampede/stage";
import type { StampedeRun } from "@/entities/pattern/catalog/cache-stampede/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, PAPER, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 248;
/** The thumbnail's row at about twice the size: users, the nginx cache, the database. */
const Y = 84;
const USERS_X = 38;
const CACHE_X = 154;
const DB_X = 280;
const POOL_W = 64;
const HOLD_MS = 1_200;

/** The status line, as the detail stage words it. */
export function statusOf(sim: CacheStampedeSimulation, copy: Copy): { text: string; tone: Tone } {
  const tick = sim.ticks.at(-1);
  const burst = latestBurst(sim);
  const active = burst?.active ?? false;
  const waiting = tick?.waiting ?? 0;
  const staleNow = (tick?.stale ?? 0) > 0;
  const freshLeft = sim.entry ? Math.max(0, sim.entry.expiresAt - sim.now) : 0;
  if (active && burst && burst.queries > 1 && !staleNow)
    return { text: copy.status.stampede(burst.queries), tone: "fail" };
  if (staleNow) return { text: copy.status.stale, tone: "block" };
  if (active && waiting > 0) return { text: copy.status.locked(waiting), tone: "probe" };
  if (active) return { text: copy.status.refresh, tone: "probe" };
  if (burst && sim.now - burst.endAt < 2000)
    return { text: copy.status.refilled(burst.queries), tone: "on" };
  if (sim.cacheState() === "fresh")
    return { text: copy.status.fresh(copy.seconds(freshLeft)), tone: "idle" };
  return { text: copy.steps.empty, tone: "block" };
}

/** A small padlock: the cache lets one request fill the key. */
function LockMark({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g fill="none" stroke={INK} strokeWidth={1.4}>
      <path d={`M${x - 3.5} ${y - 2}v-2.6a3.5 3.5 0 0 1 7 0v2.6`} />
      <rect x={x - 5.5} y={y - 2} width={11} height={8} rx={1.4} fill={PAPER} />
    </g>
  );
}

/**
 * One fixed run of the cache stampede model, looping without controls: users reading one hot
 * key through the nginx cache, the queries that reach the database with its pool, three counts
 * (queries for this expiry, requests waiting, the longest wait) and a status line.
 */
export function StampedeScene({ run }: { readonly run: StampedeRun }) {
  const copy = COPY[useLocale()];
  const period = run.runMs / run.speed + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ms = Math.min(run.runMs, Math.floor((time * run.speed) / TICK_MS) * TICK_MS);
  const [replay] = useState(() => new Replay([run.params]));
  const sim = replay.at(ms)[0]!;

  const tick = sim.ticks.at(-1);
  const burst = latestBurst(sim);
  const queries = burst?.queries ?? 0;
  const waiting = tick?.waiting ?? 0;
  const longestWait = Math.max(sim.totals().maxLatencyMs, oldestWaitMs(sim, burst));
  const { running, queued } = sim.queries();
  const queryRate = recentRate(sim, "queries");
  const cacheState = sim.cacheState();
  const fresh = freshShare(sim);
  const freshLeft = sim.entry ? Math.max(0, sim.entry.expiresAt - sim.now) : 0;
  const staleNow = (tick?.stale ?? 0) > 0;
  const queryLaneTone: Tone = queryRate > 0 ? (queries > 1 ? "block" : "probe") : "idle";
  const status = statusOf(sim, copy);
  const inLane: Point[] = [
    [USERS_X + 30, Y],
    [CACHE_X - 36, Y],
  ];
  const queryLane: Point[] = [
    [CACHE_X + 36, Y],
    [DB_X - 32, Y],
  ];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.story.at((sim.now / 1000).toFixed(1))}
      </Label>
      <Label x={WIDTH - 8} y={12} anchor="end" size={10.5} mono>
        {run.setting}
      </Label>

      <Lane points={inLane} tone={staleNow ? "block" : "on"} weight={2} />
      <Lane
        points={queryLane}
        tone={queryLaneTone}
        weight={queryRate > 0 ? Math.min(6, 2 + queryRate / 40) : 2}
      />
      {laneDots(queryRate, sim.now, 40, 6, 700).map((t, dot) => (
        <Packet key={dot} points={queryLane} t={t} tone={queryLaneTone} r={3.4} />
      ))}

      <Node
        x={USERS_X}
        y={Y}
        w={56}
        h={46}
        radius={10}
        role="client"
        glyph="users"
        glyphScale={0.95}
      />
      <Label x={USERS_X} y={Y + 36} size={10}>
        {copy.users}
      </Label>
      <Label x={USERS_X} y={Y + 50} size={10} mono>
        {copy.perSecond(run.params.requestsPerSecond)}
      </Label>

      <Node
        x={CACHE_X}
        y={Y}
        w={68}
        h={46}
        radius={10}
        role="cache"
        glyph="cache"
        glyphScale={1}
        tone={cacheState !== "fresh" ? "block" : undefined}
      />
      {run.params.proxyCacheLock ? <LockMark x={CACHE_X + 30} y={Y - 26} /> : null}
      <Label x={CACHE_X} y={Y + 36} size={10}>
        {copy.cache}
      </Label>
      <Label x={CACHE_X} y={Y + 50} size={10} tone={cacheState === "fresh" ? "idle" : "block"}>
        {cacheState === "empty"
          ? copy.steps.empty
          : cacheState === "expired"
            ? copy.steps.expired
            : copy.steps.fresh(copy.seconds(freshLeft))}
      </Label>
      {fresh !== undefined ? (
        <rect
          x={CACHE_X - 30}
          y={Y + 15}
          width={60 * fresh}
          height={3}
          rx={1.5}
          fill={INK}
          opacity={0.35}
        />
      ) : null}

      <Node
        x={DB_X}
        y={Y}
        w={60}
        h={46}
        radius={10}
        role="store"
        glyph="database"
        glyphScale={1}
        tone={queued.length > 0 ? "fail" : undefined}
      />
      <Cells
        x={DB_X - POOL_W / 2}
        y={Y + 32}
        w={POOL_W}
        h={8}
        slots={run.params.dbPool}
        gap={1.6}
        tones={running.map(queryTone)}
      />
      <Label x={DB_X} y={Y + 52} size={10} tone={queued.length > 0 ? "fail" : "idle"} mono>
        {copy.steps.dbQueue(queued.length)}
      </Label>

      <ValueLabel
        x={64}
        y={190}
        size={20}
        captionSize={9.5}
        caption={copy.burstQueries}
        value={String(queries)}
        tone={queries > 1 ? "block" : "on"}
      />
      <ValueLabel
        x={176}
        y={190}
        size={20}
        captionSize={9.5}
        caption={copy.story.waiting}
        value={String(waiting)}
        tone={waiting > 0 ? "block" : "on"}
      />
      <ValueLabel
        x={288}
        y={190}
        size={20}
        captionSize={9.5}
        caption={copy.longestWait}
        value={copy.seconds(longestWait)}
        tone={longestWait >= 1000 ? "fail" : "on"}
      />

      <Label x={WIDTH / 2} y={234} size={11.5} weight={700} tone={status.tone}>
        {status.text}
      </Label>
    </Diagram>
  );
}
