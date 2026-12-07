import { COPY } from "@/entities/pattern/catalog/template-method/copy";
import {
  COLUMNS,
  framesOf,
  outcomeOf,
  type SceneId,
} from "@/entities/pattern/catalog/template-method/simulation";
import { frameAt, HOLD_MS, playMs } from "@/entities/pattern/catalog/template-method/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const CELLS_X = 128;
const CELLS_W = 168;
const ROWS_Y = 66;

const OUTCOME_TONE = {
  copied: "block",
  fix: "probe",
  fragile: "fail",
  go: "fail",
} as const satisfies Record<SceneId, string>;

/** One chapter's scene: a fixed replay of the recorded runs, one frame per beat. */
export function TemplateMethodScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = playMs(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const frames = framesOf(scene);
  const index = frameAt(scene, Math.min(time, length - 1));
  const frame = frames[index];
  const ended = time >= length;
  const rows = frame?.rows ?? [];
  const gap = rows.length <= 2 ? 48 : rows.length === 3 ? 40 : 34;
  const columns = COLUMNS[scene];
  const slots = rows[0]?.slots ?? 1;
  const groups = columns.length > 0 ? columns.length : 0;
  const outcome = outcomeOf(scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={9.5} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      {!ended ? (
        <Label x={10} y={27} anchor="start" size={10}>
          {copy.captions[scene][index]}
        </Label>
      ) : null}
      {columns.map((name, i) => {
        const width = CELLS_W / groups;
        return (
          <Label
            key={`${name}-${i}`}
            x={CELLS_X + width * i + width / 2}
            y={50}
            size={8}
            tone={slots === groups && i > index && !ended ? "idle" : "on"}
            mono
          >
            {name}
          </Label>
        );
      })}
      {rows.map((row, r) => {
        const y = ROWS_Y + r * gap;
        return (
          <g key={row.id}>
            <Label x={12} y={y + 8} anchor="start" size={9.5} tone="on">
              {copy.row[row.id]}
            </Label>
            <Cells
              x={CELLS_X}
              y={y}
              w={CELLS_W}
              h={16}
              slots={row.slots}
              tones={row.cells}
              gap={scene === "fix" ? 2 : 3}
            />
            {row.value ? (
              <Label
                x={CELLS_X + CELLS_W + 8}
                y={y + 8}
                anchor="start"
                size={10}
                weight={700}
                mono
                tone={row.value.tone}
              >
                {copy.value(scene, row.value)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={10} y={HEIGHT - 30} anchor="start" size={8.5}>
        {copy.legend[scene]}
      </Label>
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 11}
          anchor="end"
          size={11.5}
          weight={700}
          tone={OUTCOME_TONE[scene]}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}
