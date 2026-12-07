import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/lb-algorithms/copy";
import { remap } from "@/entities/pattern/catalog/lb-algorithms/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
export const HASH_KEYS = 60;
const COLUMNS = 20;
const PITCH = 14;
const GRID_X = 36;
const ROWS = [
  { key: "modulo", y: 52 },
  { key: "ring", y: 140 },
] as const;
const ADD_AT_MS = 1_000;
const SWEEP_MS = 1_200;
const PLAY_MS = ADD_AT_MS + SWEEP_MS;
const HOLD_MS = 2_400;

/**
 * Sixty keys hashed to backends a to d, then e is added. Keys turn amber, in order, when they now
 * hash to a different backend: most of them with hash mod n, about a fifth with the hash ring.
 */
export function HashScene() {
  const copy = COPY[useLocale()].hash;
  const moved = useMemo(() => remap(HASH_KEYS), []);
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const shown = Math.max(0, Math.min(1, (time - ADD_AT_MS) / SWEEP_MS)) * HASH_KEYS;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={16} anchor="start" size={10.5} mono>
        {time < ADD_AT_MS ? copy.before : `${copy.before}, ${copy.added}`}
      </Label>
      {ROWS.map((row) => {
        const flags = moved[row.key];
        const count = flags.filter((flag, index) => flag && index < shown).length;
        return (
          <g key={row.key}>
            <Label x={10} y={row.y - 8} anchor="start" size={10} weight={700} mono>
              {copy[row.key]}
            </Label>
            <Label
              x={WIDTH - 10}
              y={row.y - 8}
              anchor="end"
              size={10}
              mono
              tone={count > 0 ? "block" : "on"}
            >
              {copy.moved(count, HASH_KEYS)}
            </Label>
            {flags.map((flag, index) => (
              <circle
                key={index}
                cx={GRID_X + (index % COLUMNS) * PITCH}
                cy={row.y + 10 + Math.floor(index / COLUMNS) * PITCH}
                r={4.4}
                fill={toneColor(flag && index < shown ? "block" : "on")}
              />
            ))}
          </g>
        );
      })}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 10} y={HEIGHT - 9} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
