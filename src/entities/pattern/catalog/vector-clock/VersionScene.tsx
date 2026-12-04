import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/vector-clock/copy";
import {
  clockText,
  HOLD_MS,
  run,
  stateAt,
  stepCount,
  type Params,
} from "@/entities/pattern/catalog/vector-clock/simulation";
import {
  outcomeOf,
  rowActor,
  rowClock,
  versionTone,
} from "@/entities/pattern/catalog/vector-clock/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, PAPER, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const ROW_Y = 20;
const ROW_GAP = 25;
const CHIP_H = 34;

/**
 * One fixed run as a list that fills in step by step: who wrote through which node, the value,
 * and the vector clock of the new version (or the context a read returned). Below it, the
 * versions the store keeps: amber while there are siblings.
 */
export function VersionScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt);
  const now = Math.min(time, trace.endsAt);
  const ended = time >= trace.endsAt;
  const state = stateAt(trace, now);
  const outcome = outcomeOf(trace, stateAt(trace, trace.endsAt), copy);
  const panelY = ROW_Y + stepCount(trace) * ROW_GAP + 6;
  const chipY = panelY + 16;
  const footY = chipY + CHIP_H + 18;
  const tone = versionTone(state);
  const chipW = state.versions.length > 1 ? 164 : 200;

  return (
    <Diagram width={WIDTH} height={footY + 12} title={copy.title}>
      {state.rows.map((row, index) => {
        const y = ROW_Y + index * ROW_GAP;
        return (
          <g key={row.at}>
            <rect
              x={8}
              y={y - 10}
              width={WIDTH - 16}
              height={20}
              rx={4}
              fill={PAPER}
              stroke={GRID}
              strokeWidth={0.9}
            />
            <Label x={14} y={y} anchor="start" size={10} weight={650} tone="on">
              {rowActor(row, copy)}
            </Label>
            <Label x={112} y={y} anchor="start" size={10} tone="on">
              {row.values.length > 0 ? row.values.join(" | ") : copy.nothing}
            </Label>
            <Label x={WIDTH - 14} y={y} anchor="end" size={10} weight={650} mono tone="probe">
              {rowClock(trace, row, copy)}
            </Label>
          </g>
        );
      })}

      <Label x={8} y={panelY} anchor="start" size={10}>
        {trace.shows === "lagging" ? copy.lagging : copy.stored}
      </Label>
      {state.versions.map((version, index) => {
        const x = state.versions.length > 1 ? 8 + index * (chipW + 8) : (WIDTH - chipW) / 2;
        return (
          <g key={`${version.value}-${index}`}>
            <rect
              x={x}
              y={chipY}
              width={chipW}
              height={CHIP_H}
              rx={6}
              fill={tone === "block" ? STATE.block.soft : PAPER}
              stroke={toneColor(tone)}
              strokeWidth={1.2}
            />
            <Label x={x + chipW / 2} y={chipY + 11} size={10.5} weight={700} tone="on">
              {version.value}
            </Label>
            <Label x={x + chipW / 2} y={chipY + 25} size={9.5} mono tone={tone}>
              {trace.params.scenario === "lww"
                ? copy.time(version.timestamp)
                : clockText(version.clock)}
            </Label>
          </g>
        );
      })}

      {ended ? (
        <Label x={WIDTH - 8} y={footY} anchor="end" size={11.5} weight={700} tone={outcome.tone}>
          {outcome.text}
        </Label>
      ) : (
        <Label x={8} y={footY} anchor="start" size={10} mono>
          {copy.time(now)}
        </Label>
      )}
    </Diagram>
  );
}
