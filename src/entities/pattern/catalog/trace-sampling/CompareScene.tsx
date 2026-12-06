import { COPY } from "@/entities/pattern/catalog/trace-sampling/copy";
import { RUN, scenario } from "@/entities/pattern/catalog/trace-sampling/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const HOLD_MS = 3000;
const ROW_MS = 600;
export const COMPARED = ["keepall", "head10", "head1", "tail5"] as const;
const COLUMNS = [92, 178, 264] as const;
const BAR_W = 70;

/** The recorded runs side by side: errors kept, slow traces kept, spans stored. */
export function CompareScene() {
  const copy = COPY[useLocale()].compare;
  const play = ROW_MS * COMPARED.length;
  const time = useLoopTime(play + HOLD_MS, play);
  const all = scenario("keepall");
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      {copy.columns.map((column, index) => (
        <Label key={column} x={COLUMNS[index]!} y={38} anchor="start" size={9} mono>
          {column}
        </Label>
      ))}
      {COMPARED.map((name, index) => {
        const row = scenario(name);
        const y = 62 + index * 34;
        const shown = Math.min(1, Math.max(0, (time - index * ROW_MS) / (ROW_MS * 0.8)));
        const values = [
          { share: row.keptError / RUN.load.error, text: String(row.keptError) },
          { share: row.keptSlow / RUN.load.slow, text: String(row.keptSlow) },
          { share: row.spans / all.spans, text: row.spans.toLocaleString("en-US") },
        ];
        const isTail = name === "tail5";
        return (
          <g key={name}>
            <Label
              x={8}
              y={y}
              anchor="start"
              size={9.5}
              weight={700}
              tone={isTail ? "probe" : "on"}
            >
              {copy.rows[name]}
            </Label>
            {values.map((value, column) => {
              const x = COLUMNS[column]!;
              const isMissed = column < 2 && value.share < 1;
              return (
                <g key={column}>
                  <rect x={x} y={y - 9} width={BAR_W} height={8} rx={2} fill={GRID} />
                  <rect
                    x={x}
                    y={y - 9}
                    width={BAR_W * value.share * shown}
                    height={8}
                    rx={2}
                    fill={isMissed ? STATE.fail.strong : column === 2 ? INK : STATE.probe.strong}
                  />
                  {shown >= 1 ? (
                    <Label
                      x={x}
                      y={y + 7}
                      anchor="start"
                      size={9}
                      mono
                      tone={isMissed ? "fail" : "on"}
                    >
                      {value.text}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={10.5} weight={700} tone="probe">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
