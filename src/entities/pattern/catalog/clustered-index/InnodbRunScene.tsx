import { COPY } from "@/entities/pattern/catalog/clustered-index/copy";
import { RUN } from "@/entities/pattern/catalog/clustered-index/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const BAR_X = 98;
const BAR_MAX = 190;
const GROW_MS = 900;
const PLAY_MS = GROW_MS * 3;
const HOLD_MS = 3_000;

/**
 * The recorded MySQL 8.4 InnoDB run, one pair of bars at a time: page requests for 100 rows found
 * through the customer index (id only, then amount), the customer index's leaf pages with a
 * BIGINT and a CHAR(36) primary key, and PRIMARY's leaf pages for ascending and scrambled inserts.
 */
export function InnodbRunScene() {
  const copy = COPY[useLocale()].run;
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  const groups = [
    {
      caption: copy.lookup,
      bars: [
        { label: copy.idOnly, value: RUN.secondary.idOnly, cost: false },
        { label: copy.amount, value: RUN.secondary.amount, cost: true },
      ],
    },
    {
      caption: copy.width,
      bars: [
        { label: copy.bigint, value: RUN.keyWidth.bigint.secondaryLeaves, cost: false },
        { label: copy.uuid, value: RUN.keyWidth.uuid.secondaryLeaves, cost: true },
      ],
    },
    {
      caption: copy.order,
      bars: [
        { label: copy.ascending, value: RUN.insertOrder.ascending.leaves, cost: false },
        { label: copy.scrambled, value: RUN.insertOrder.scrambled.leaves, cost: true },
      ],
    },
  ];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header(RUN.mysql.version)}
      </Label>
      {groups.map((group, index) => {
        const top = 34 + index * 58;
        const grown = Math.min(1, Math.max(0, (time - index * GROW_MS) / GROW_MS));
        const largest = Math.max(...group.bars.map((bar) => bar.value));
        return (
          <g key={group.caption}>
            <Label x={8} y={top} anchor="start" size={9.5}>
              {group.caption}
            </Label>
            {group.bars.map((bar, row) => {
              const y = top + 17 + row * 19;
              const width = Math.max(2, (bar.value / largest) * BAR_MAX * grown);
              return (
                <g key={bar.label}>
                  <Label x={8} y={y} anchor="start" size={9.5} weight={650} mono tone="on">
                    {bar.label}
                  </Label>
                  <rect
                    x={BAR_X}
                    y={y - 7}
                    width={width}
                    height={14}
                    rx={3}
                    fill={bar.cost ? STATE.block.soft : ROLE_FILL.store}
                    stroke={bar.cost ? STATE.block.strong : INK}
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
                      tone={bar.cost ? "block" : "on"}
                    >
                      {bar.value.toLocaleString("en-US")}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 8} y={HEIGHT - 10} anchor="end" size={10.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
