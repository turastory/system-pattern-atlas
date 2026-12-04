import { COPY } from "@/entities/pattern/catalog/crdt/copy";
import { automergeStep } from "@/entities/pattern/catalog/crdt/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const COLUMN = { A: 8, B: 180 } as const;
const COLUMN_W = 164;
/** When each piece appears, in ms of the loop. */
const OP_AT = { A: [500, 1_100, 1_700], B: [800, 1_400, 2_000] } as const;
const MERGE_AT = { AB: 2_800, BA: 3_600 } as const;
const OUTCOME_AT = 4_400;
const PERIOD_MS = 7_400;

/**
 * The recorded Automerge run: Alice and Bob change their own replica of the same document, then
 * each replica merges the other. Both merge orders give the same document; plainLikes and title
 * keep one winner and report the other value as a conflict.
 */
export function AutomergeScene() {
  const copy = COPY[useLocale()].automerge;
  const now = useLoopTime(PERIOD_MS, PERIOD_MS - 1);
  const a = automergeStep("A");

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header}
      </Label>
      <Label x={8} y={28} anchor="start" size={10}>
        {copy.base}
      </Label>
      {(["A", "B"] as const).map((replica) => (
        <g key={replica}>
          <Label x={COLUMN[replica] + 4} y={48} anchor="start" size={11} weight={700} tone="on">
            {copy.replicas[replica]}
          </Label>
          {copy.ops[replica].map((op, index) =>
            now >= OP_AT[replica][index]! ? (
              <g key={op}>
                <rect
                  x={COLUMN[replica]}
                  y={57 + index * 18}
                  width={COLUMN_W}
                  height={15}
                  rx={3}
                  fill={PAPER}
                  stroke={WIRE}
                  strokeWidth={1}
                />
                <Label
                  x={COLUMN[replica] + 6}
                  y={65 + index * 18}
                  anchor="start"
                  size={9.5}
                  mono
                  tone="on"
                >
                  {op}
                </Label>
              </g>
            ) : null,
          )}
        </g>
      ))}
      {(["AB", "BA"] as const).map((merged, column) => {
        if (now < MERGE_AT[merged]) return null;
        const step = automergeStep(merged);
        const x0 = column === 0 ? COLUMN.A : COLUMN.B;
        const rows = [
          { name: copy.rows.cart, value: step.cart, conflict: false },
          { name: copy.rows.likes, value: step.likes, conflict: false },
          {
            name: copy.rows.plain,
            value: copy.conflict(step.plainLikes, a.plainLikes),
            conflict: true,
          },
          { name: copy.rows.title, value: copy.conflict(step.title, a.title), conflict: true },
        ];
        return (
          <g key={merged}>
            <rect
              x={x0}
              y={120}
              width={COLUMN_W}
              height={86}
              rx={6}
              fill={ROLE_FILL.store}
              stroke={INK}
              strokeWidth={1.2}
            />
            <Label x={x0 + 8} y={131} anchor="start" size={10.5} weight={700} mono tone="on">
              {copy.merged[merged]}
            </Label>
            {rows.map((row, index) => (
              <g key={row.name}>
                {row.conflict ? (
                  <rect
                    x={x0 + 4}
                    y={140 + index * 16}
                    width={COLUMN_W - 8}
                    height={14}
                    rx={3}
                    fill={STATE.block.soft}
                    stroke={STATE.block.strong}
                    strokeWidth={0.8}
                  />
                ) : null}
                <Label x={x0 + 8} y={147.5 + index * 16} anchor="start" size={9.5} mono>
                  {row.name}
                </Label>
                <Label
                  x={x0 + COLUMN_W - 8}
                  y={147.5 + index * 16}
                  anchor="end"
                  size={9.5}
                  weight={650}
                  tone={row.conflict ? "block" : "on"}
                >
                  {row.value}
                </Label>
              </g>
            ))}
          </g>
        );
      })}
      {now >= OUTCOME_AT ? (
        <Label x={WIDTH - 8} y={226} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={226} anchor="end" size={10.5} tone="on">
          {now < MERGE_AT.AB ? copy.editing : copy.merging}
        </Label>
      )}
    </Diagram>
  );
}
