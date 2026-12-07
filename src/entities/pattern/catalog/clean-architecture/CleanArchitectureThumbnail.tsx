import { COPY } from "@/entities/pattern/catalog/clean-architecture/copy";
import {
  CLEAN_PACKAGES,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/clean-architecture/recordedRuns";
import {
  packageAt,
  packageTone,
  type RingLayout,
} from "@/entities/pattern/catalog/clean-architecture/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, toneColor, WIRE, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LAYOUT: RingLayout = { cx: 88, cy: 56, radii: [11, 24, 37, 50] };
const FILLS: readonly Role[] = ["store", "service", "queue", "worker"];

/**
 * The card loop: a change in the outer storage adapter lights only it and the web package; then a
 * change in the entity at the centre lights four of the six.
 */
export function CleanArchitectureThumbnail() {
  const copy = COPY[useLocale()];
  const { beats, beatMs, stillAtMs } = THUMBNAIL_SCENARIO;
  const time = useLoopTime(beats.length * beatMs, stillAtMs);
  const index = Math.min(beats.length - 1, Math.floor(time / beatMs));
  const run = beats[index] ?? beats[0];
  const share = (time - index * beatMs) / beatMs;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {[3, 2, 1, 0].map((ring) => (
          <circle
            key={ring}
            cx={LAYOUT.cx}
            cy={LAYOUT.cy}
            r={LAYOUT.radii[ring]}
            fill={ROLE_FILL[FILLS[ring] ?? "worker"]}
            stroke={WIRE}
            strokeWidth={0.8}
          />
        ))}
        {CLEAN_PACKAGES.map((pkg) => {
          const [x, y] = packageAt(LAYOUT, pkg);
          const tone = packageTone(run, pkg, share);
          return (
            <circle
              key={pkg}
              cx={x}
              cy={y}
              r={4}
              fill={tone ? toneColor(tone) : PAPER}
              stroke={tone ? "none" : INK}
              strokeWidth={0.9}
            />
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
