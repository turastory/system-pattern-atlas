import { COPY } from "@/entities/pattern/catalog/time-ordered-id/copy";
import { megabytes, PG_RUN } from "@/entities/pattern/catalog/time-ordered-id/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;
const BAR_X = 66;
const BAR_MAX = 150;
const ROW_Y = [48, 82, 116] as const;
const LABEL = { bigint_identity: "bigint", uuidv7: "uuidv7", uuidv4: "uuidv4" } as const;
const GROW_MS = 900;
const PLAY_MS = GROW_MS * 4;
const HOLD_MS = 2_800;

/**
 * The recorded PostgreSQL 18 run: the primary key index size and average leaf density for one
 * million rows keyed by bigint identity, uuidv7() and uuidv4(), bar by bar, then how many of
 * 100,000 ids made in a row were smaller than the id before them.
 */
export function PgRunScene() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const largest = Math.max(...PG_RUN.index.map((result) => result.indexBytes));

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.pg.title}>
      <Label x={8} y={14} anchor="start" size={10.5} mono>
        {copy.pg.header(PG_RUN.version)}
      </Label>
      {PG_RUN.index.map((result, index) => {
        const grown = Math.min(1, Math.max(0, (time - index * GROW_MS) / GROW_MS));
        const width = (result.indexBytes / largest) * BAR_MAX * grown;
        const y = ROW_Y[index]!;
        const sparse = result.key === "uuidv4";
        return (
          <g key={result.key}>
            <Label x={8} y={y} anchor="start" size={10} weight={700} mono tone="on">
              {LABEL[result.key]}
            </Label>
            <rect
              x={BAR_X}
              y={y - 9}
              width={width}
              height={18}
              rx={3}
              fill={sparse ? STATE.block.soft : ROLE_FILL.store}
              stroke={sparse ? STATE.block.strong : INK}
              strokeWidth={1}
            />
            {grown >= 1 ? (
              <Label
                x={BAR_X + width + 6}
                y={y}
                anchor="start"
                size={9.5}
                mono
                tone={sparse ? "block" : "on"}
              >
                {copy.pg.size(megabytes(result.indexBytes), result.avgLeafDensity.toFixed(1))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {time >= GROW_MS * 3 ? (
        <g>
          <Label x={8} y={152} anchor="start" size={9.5}>
            {copy.pg.order}
          </Label>
          <Label x={8} y={172} anchor="start" size={10} weight={700} mono tone="on">
            {`uuidv7 ${PG_RUN.inversions.uuidv7}`}
          </Label>
          <Label x={130} y={172} anchor="start" size={10} weight={700} mono tone="block">
            {`uuidv4 ${PG_RUN.inversions.uuidv4}`}
          </Label>
        </g>
      ) : null}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 8} y={202} anchor="end" size={11} weight={700} tone="on">
          {copy.pg.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
