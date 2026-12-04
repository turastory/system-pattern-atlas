import { COPY } from "@/entities/pattern/catalog/covering-index/copy";
import { RUN } from "@/entities/pattern/catalog/covering-index/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const BAR_X = 140;
const BAR_MAX = 160;
const GROW_MS = 750;
const BARS = 6;
const PLAY_MS = GROW_MS * BARS;
const HOLD_MS = 3_000;

/**
 * The recorded runs, bar by bar: Heap Fetches of the PostgreSQL 17 Index Only Scan with the
 * INCLUDE index before VACUUM, after it, after 200 updates and after a second VACUUM; then MySQL
 * 8.4 buffer pool page requests for the same query with (customer_id) and (customer_id, amount).
 */
export function RunScene() {
  const copy = COPY[useLocale()].run;
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const grownOf = (order: number) => Math.min(1, Math.max(0, (time - order * GROW_MS) / GROW_MS));
  const pgMax = Math.max(...RUN.stages.map((stage) => stage.heapFetches));

  const bar = (
    order: number,
    y: number,
    label: string,
    value: number,
    max: number,
    cost: boolean,
  ) => {
    const grown = grownOf(order);
    const width = Math.max(2, (value / max) * BAR_MAX * grown);
    return (
      <g key={`${order}`}>
        <Label
          x={8}
          y={y}
          anchor="start"
          size={9.5}
          weight={650}
          mono={label.startsWith("(")}
          tone="on"
        >
          {label}
        </Label>
        <rect
          x={BAR_X}
          y={y - 7}
          width={width}
          height={14}
          rx={3}
          fill={cost ? STATE.block.soft : ROLE_FILL.store}
          stroke={cost ? STATE.block.strong : INK}
          strokeWidth={1}
        />
        {grown >= 1 ? (
          <Label
            x={BAR_X + width + 6}
            y={y}
            anchor="start"
            size={9.5}
            mono
            weight={650}
            tone={cost ? "block" : "on"}
          >
            {value.toLocaleString("en-US")}
          </Label>
        ) : null}
      </g>
    );
  };

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={9.5}>
        {copy.pgHeader(RUN.pgVersion)}
      </Label>
      {RUN.stages.map((stage, index) =>
        bar(
          index,
          32 + index * 20,
          copy.stages[index]!,
          stage.heapFetches,
          pgMax,
          stage.heapFetches > 0,
        ),
      )}
      <Label x={8} y={124} anchor="start" size={9.5}>
        {copy.myHeader(RUN.mysqlVersion)}
      </Label>
      {bar(4, 144, copy.keyOnly, RUN.mysql.keyOnly, RUN.mysql.keyOnly, true)}
      {bar(5, 164, copy.composite, RUN.mysql.composite, RUN.mysql.keyOnly, false)}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 8} y={HEIGHT - 12} anchor="end" size={10.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
