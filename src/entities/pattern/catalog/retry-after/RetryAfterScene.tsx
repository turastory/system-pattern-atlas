import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/retry-after/copy";
import { run } from "@/entities/pattern/catalog/retry-after/simulation";
import {
  attemptBins,
  clientRow,
  clientTally,
  runTally,
  seconds,
} from "@/entities/pattern/catalog/retry-after/stage";
import type { RetryScene } from "@/entities/pattern/catalog/retry-after/story";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { TimeBand } from "@/shared/sim/steps";
import { TimeAxis, TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const SX = 14;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;
const BIN_MS = 250;
const BIN_MAX = 20;

/**
 * One fixed run of the Retry-After model, looping with no controls. "rows": one client per row
 * on a time axis, waits dashed (amber when guessed by back-off), attempts as dots, 429 in amber.
 * "bins": twenty clients per strip, attempts per 250 ms, rejected in amber on top. The amber band
 * behind each strip is the time the server rejects everything.
 */
export function RetryAfterScene({ scene }: { readonly scene: RetryScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [results] = useState(() => scene.runs.map((r) => run(r.params)));
  const now = Math.min(time, scene.runMs);
  const ended = time >= scene.runMs;
  const scale: TimeScale = { x: SX, w: WIDTH - 2 * SX, maxMs: scene.runMs };
  const first = scene.runs[0]?.params;
  const ticks = Array.from({ length: Math.floor(scene.runMs / 1000) + 1 }, (_, i) => i * 1000);
  const rows = scene.view === "rows";
  const top = 30;
  const gap = rows ? 46 : 80;
  const lastY0 = top + gap * (scene.runs.length - 1);
  const axisY = lastY0 + (rows ? 46 : 74);
  const height = axisY + 26;
  const cursor = timeX(scale, now);
  /** The rejecting stretch and the cursor, drawn over one row's strip only so they stay off the labels. */
  const strip = (key: number, y1: number, y2: number) => (
    <g key={`strip-${key}`}>
      {first ? (
        <TimeBand
          scale={scale}
          from={0}
          to={first.openAtMs}
          y1={y1}
          y2={y2}
          tone="block"
          opacity={0.08}
        />
      ) : null}
      {ended ? null : <path d={`M${cursor} ${y1}V${y2}`} stroke={INK} strokeWidth={1} />}
    </g>
  );

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {first ? (
        <Label x={SX} y={14} anchor="start" size={10} tone="block">
          {copy.blocked[first.rejectStatus]}
        </Label>
      ) : null}

      {scene.runs.map((r, index) => {
        const result = results[index];
        if (!result) return null;
        const y0 = top + gap * index;
        if (rows) {
          const client = result.clients[0];
          if (!client) return null;
          const row = clientRow(client, now);
          const tally = clientTally(client, now);
          const cy = y0 + 20;
          const right = [
            tally.rejected > 0 ? copy.rejected(r.params.rejectStatus, tally.rejected) : null,
            tally.okAt !== undefined ? copy.ok(seconds(tally.okAt)) : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <g key={index}>
              {strip(index, cy - 8, cy + 7)}
              <Label x={SX} y={y0 + 4} anchor="start" size={11} tone="on" weight={600}>
                {copy.rows[r.kind === "none" ? "none" : "same"]}
              </Label>
              <Label x={WIDTH - SX} y={y0 + 4} anchor="end" size={10} mono>
                {right}
              </Label>
              <TimeRow scale={scale} y={cy} h={10} spans={row.spans} marks={row.marks} />
              {row.waitLabels.map((label) => (
                <Label
                  key={label.from}
                  x={(timeX(scale, label.from) + timeX(scale, label.to)) / 2}
                  y={cy + 16}
                  size={9}
                  mono
                >
                  {label.text}
                </Label>
              ))}
            </g>
          );
        }
        const tally = runTally(result, now);
        const total = result.clients.length;
        const last = Math.max(
          0,
          ...result.attempts.filter((a) => a.status === 200).map((a) => a.at),
        );
        const baseline = y0 + 52;
        return (
          <g key={index}>
            {strip(index, baseline - 38, baseline + 2)}
            <Label x={SX} y={y0 + 4} anchor="start" size={11} tone="on" weight={600}>
              {copy.runs[r.kind === "none" ? "same" : r.kind]}
            </Label>
            <Label x={WIDTH - SX} y={baseline + 14} anchor="end" size={10} mono>
              {ended && tally.through === total
                ? `${copy.runTally(r.params.rejectStatus, tally.rejected, tally.through, total)}, ${copy.lastOk(seconds(last))}`
                : copy.runTally(r.params.rejectStatus, tally.rejected, tally.through, total)}
            </Label>
            <TimeBins
              scale={scale}
              binMs={BIN_MS}
              bins={attemptBins(result, now, BIN_MS)}
              y={baseline}
              h={36}
              max={BIN_MAX}
            />
          </g>
        );
      })}

      <TimeAxis scale={scale} y={axisY} ticks={ticks} size={10} />
    </Diagram>
  );
}
