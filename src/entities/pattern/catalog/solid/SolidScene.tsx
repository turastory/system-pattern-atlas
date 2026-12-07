import { COPY } from "@/entities/pattern/catalog/solid/copy";
import { framesOf, outcomeOf, type SceneId } from "@/entities/pattern/catalog/solid/simulation";
import { frameAt, HOLD_MS, playMs } from "@/entities/pattern/catalog/solid/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const CELLS_X = 128;
const CELLS_W = 160;
const ROWS_Y = 52;

const OUTCOME_TONE = {
  srp: "probe",
  ocp: "probe",
  lsp: "fail",
  isp: "probe",
  dip: "probe",
} as const satisfies Record<SceneId, string>;

/** One chapter's scene: a fixed replay of the recorded runs, one frame per beat. */
export function SolidScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = playMs(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const frames = framesOf(scene);
  const index = frameAt(scene, Math.min(time, length - 1));
  const rows = frames[index]?.rows ?? [];
  const ended = time >= length;
  const gap = rows.length <= 2 ? 52 : rows.length <= 4 ? 36 : 25;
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
      {rows.map((row, r) => {
        const y = ROWS_Y + r * gap;
        return (
          <g key={row.id}>
            <Label x={12} y={y + 7} anchor="start" size={9} tone="on">
              {copy.row[row.id]}
            </Label>
            <Cells
              x={CELLS_X}
              y={y}
              w={CELLS_W}
              h={14}
              slots={row.slots}
              tones={row.cells}
              gap={row.slots > 10 ? 1.5 : 3}
            />
            {row.value ? (
              <Label
                x={CELLS_X + CELLS_W + 8}
                y={y + 7}
                anchor="start"
                size={9.5}
                weight={700}
                mono
                tone={row.value.tone}
              >
                {copy.value(row.value)}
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
