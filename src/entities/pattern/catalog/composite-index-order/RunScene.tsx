import { COPY } from "@/entities/pattern/catalog/composite-index-order/copy";
import { RUN } from "@/entities/pattern/catalog/composite-index-order/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 226;
const BAR_X = 8;
const BAR_MAX = 210;
const ROW_TOP = 44;
const ROW_GAP = 32;
const GROW_MS = 900;
const PLAY_MS = GROW_MS * RUN.mysql.length;
const HOLD_MS = 3_000;

/**
 * The recorded MySQL 8.4 runs, row by row: the condition and key_len, then a bar of index entries
 * read (Handler_read_next) with the rows returned inside it. The last two rows share key_len 10
 * with the third but read more entries than they return.
 */
export function RunScene() {
  const copy = COPY[useLocale()].run;
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const max = Math.max(...RUN.mysql.map((condition) => condition.read));

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={9}>
        {copy.header(RUN.mysqlVersion)}
      </Label>
      <Label x={8} y={26} anchor="start" size={8.5}>
        {copy.legend}
      </Label>
      {RUN.mysql.map((condition, order) => {
        const y = ROW_TOP + order * ROW_GAP;
        const grown = Math.min(1, Math.max(0, (time - order * GROW_MS) / GROW_MS));
        const readWidth = Math.max(2, (condition.read / max) * BAR_MAX * grown);
        const keptWidth = Math.max(2, (condition.returned / max) * BAR_MAX * grown);
        const isWasted = condition.read > condition.returned;
        return (
          <g key={condition.key}>
            <Label x={8} y={y} anchor="start" size={8} mono tone="on">
              {condition.index === "good" ? condition.where : copy.rangeFirst}
            </Label>
            <Label x={WIDTH - 8} y={y} anchor="end" size={8.5} mono weight={650} tone="on">
              {copy.keyLen(condition.keyLen)}
            </Label>
            <rect
              x={BAR_X}
              y={y + 7}
              width={readWidth}
              height={11}
              rx={2}
              fill={isWasted ? STATE.block.soft : STATE.probe.soft}
              stroke={isWasted ? STATE.block.strong : STATE.probe.strong}
              strokeWidth={0.8}
            />
            <rect
              x={BAR_X}
              y={y + 7}
              width={keptWidth}
              height={11}
              rx={2}
              fill={STATE.probe.strong}
              stroke={INK}
              strokeWidth={0.4}
            />
            {grown >= 1 ? (
              <Label
                x={BAR_X + readWidth + 6}
                y={y + 12.5}
                anchor="start"
                size={8.5}
                mono
                weight={650}
                tone={isWasted ? "block" : "on"}
              >
                {`${condition.read.toLocaleString("en-US")} / ${condition.returned.toLocaleString("en-US")}`}
              </Label>
            ) : null}
          </g>
        );
      })}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 8} y={HEIGHT - 10} anchor="end" size={10.5} weight={700} tone="block">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
