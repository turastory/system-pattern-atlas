import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/cache-stampede/copy";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/cache-stampede/simulation";
import {
  laneDots,
  latestBurst,
  recentRate,
  Replay,
} from "@/entities/pattern/catalog/cache-stampede/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, PAPER } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Row centres: the run without proxy_cache_lock, then the one with it. */
const ROWS = [34, 82] as const;

/** A small padlock: this row's cache lets one request fill the key. */
function LockMark({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g fill="none" stroke={INK} strokeWidth={1.1}>
      <path d={`M${x - 2} ${y - 1}v-1.6a2 2 0 0 1 4 0v1.6`} />
      <rect x={x - 3.2} y={y - 1} width={6.4} height={4.6} rx={0.8} fill={PAPER} />
    </g>
  );
}

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying
 * one expiry of a hot key without the lock (100 queries pile up at the DB) and with it (one).
 */
export function CacheStampedeThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const [replay] = useState(() => new Replay(THUMBNAIL_SCENARIO.runs));
  const sims = replay.at(time);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {sims.map((sim, row) => {
            const y = ROWS[row] ?? 0;
            const { running, queued } = sim.queries();
            const queryRate = recentRate(sim, "queries");
            const burst = latestBurst(sim);
            const queries = burst?.queries ?? 0;
            const missing = sim.cacheState() !== "fresh";
            const inLane: Point[] = [
              [29, y],
              [47, y],
            ];
            const queryLane: Point[] = [
              [79, y],
              [99, y],
            ];
            const queryTone = queryRate > 0 ? (queries > 1 ? "block" : "probe") : "idle";
            return (
              <g key={row}>
                <Lane points={inLane} tone="on" weight={1.4} />
                <Lane
                  points={queryLane}
                  tone={queryTone}
                  weight={queryRate > 0 ? Math.min(3.4, 1.2 + queryRate / 60) : 1.2}
                />
                {laneDots(queryRate, sim.now, 40, 4, 700).map((t, dot) => (
                  <Packet key={dot} points={queryLane} t={t} tone={queryTone} r={1.8} />
                ))}
                <Node
                  x={16}
                  y={y}
                  w={24}
                  h={22}
                  radius={5}
                  role="client"
                  glyph="users"
                  glyphScale={0.5}
                />
                <Node
                  x={63}
                  y={y}
                  w={28}
                  h={22}
                  radius={5}
                  role="cache"
                  glyph="cache"
                  glyphScale={0.55}
                  tone={missing ? "block" : undefined}
                />
                <Node
                  x={115}
                  y={y}
                  w={28}
                  h={22}
                  radius={5}
                  role="store"
                  glyph="database"
                  glyphScale={0.55}
                  tone={queued.length > 0 ? "fail" : undefined}
                />
                {sim.params.proxyCacheLock ? <LockMark x={63} y={y - 18} /> : null}
                <ValueLabel
                  x={155}
                  y={y}
                  size={14}
                  value={String(queries)}
                  tone={queries > 1 ? "block" : running.length > 0 ? "probe" : "on"}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
