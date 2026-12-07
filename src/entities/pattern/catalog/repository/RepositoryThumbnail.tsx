import { COPY } from "@/entities/pattern/catalog/repository/copy";
import { shapeOf, THUMBNAIL } from "@/entities/pattern/catalog/repository/simulation";
import { gridAt, litCount } from "@/entities/pattern/catalog/repository/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: two query logs for one screen of 50 orders. Top, a generic repository with one
 * findById per order fills 51 statement cells. Bottom, a method shaped for the screen fills one.
 */
export function RepositoryThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const generic = shapeOf("generic").statements;
  const shaped = shapeOf("shaped").statements;
  const shownGeneric = litCount(generic, share);
  const shownShaped = litCount(shaped, share);
  const cells = (count: number, shown: number, y: number, tone: Tone) =>
    Array.from({ length: count }, (_, index) => {
      const [x, top] = gridAt(index, 17, [20, y], 8);
      const on = index < shown;
      return (
        <rect
          key={index}
          x={x}
          y={top}
          width={6}
          height={6}
          rx={1}
          fill={on ? toneColor(tone) : ROLE_FILL.worker}
          fillOpacity={on ? 0.4 : 1}
          stroke={on ? toneColor(tone) : WIRE}
          strokeWidth={0.6}
        />
      );
    });
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {cells(generic, shownGeneric, 16, "fail")}
          <Label x={170} y={28} anchor="end" size={8} mono tone={shownGeneric ? "fail" : "idle"}>
            {`${shownGeneric}`}
          </Label>
          {cells(shaped, shownShaped, 80, "probe")}
          <Label x={170} y={83} anchor="end" size={8} mono tone={shownShaped ? "probe" : "idle"}>
            {`${shownShaped}`}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
