import { COPY } from "@/entities/pattern/catalog/template-method/copy";
import { framesOf } from "@/entities/pattern/catalog/template-method/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const BEAT_MS = 600;
const HOLD_MS = 1_600;
const FRAMES = framesOf("fix");
const LENGTH = FRAMES.length * BEAT_MS;

/**
 * The card loop, the "fix" scene in small: top, three copied import jobs; bottom, one skeleton
 * with steps. The same 12 tests fail the close check in every job; fixing it edits 3 files on
 * top and 1 at the bottom, then both rows pass 12 of 12.
 */
export function TemplateMethodThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const frame = FRAMES[Math.min(FRAMES.length - 1, Math.floor(time / BEAT_MS))];
  const labels = [copy.thumb.copied, copy.thumb.template];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {frame?.rows.map((row, r) => {
            const y = 22 + r * 44;
            return (
              <g key={row.id}>
                <Label x={10} y={y - 8} anchor="start" size={8} tone="on">
                  {labels[r]}
                </Label>
                <Cells x={10} y={y} w={112} h={14} slots={row.slots} tones={row.cells} gap={1.5} />
                {row.value ? (
                  <Label
                    x={128}
                    y={y + 7}
                    anchor="start"
                    size={8}
                    weight={700}
                    mono
                    tone={row.value.tone}
                  >
                    {copy.value("fix", row.value)}
                  </Label>
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
