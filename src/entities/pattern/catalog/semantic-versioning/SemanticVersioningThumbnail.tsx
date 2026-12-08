import { COPY } from "@/entities/pattern/catalog/semantic-versioning/copy";
import { RECORDED } from "@/entities/pattern/catalog/semantic-versioning/recordedRuns";
import { Chip } from "@/entities/pattern/catalog/semantic-versioning/VersionChip";
import { pickOf, THUMBNAIL } from "@/entities/pattern/catalog/semantic-versioning/simulation";
import { chipBox } from "@/entities/pattern/catalog/semantic-versioning/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LEFT = 10;
const RIGHT = 166;

/** One row: four published versions, the ^1.2.0 bracket, the version npm installed. */
function Row({
  y,
  scenario,
  show,
}: {
  readonly y: number;
  readonly scenario: "mislabel" | "major";
  readonly show: number;
}) {
  const recorded = RECORDED.npm[scenario];
  const pick = pickOf(recorded);
  const boxes = pick.published.map((_, i) => chipBox(i, pick.published.length, LEFT, RIGHT, 4));
  const last = boxes[pick.inRange.length - 1];
  const tone: Tone = recorded.check === "PASS" ? "probe" : "fail";
  return (
    <g>
      {pick.published.map((version, i) => {
        const box = boxes[i];
        if (!box) return null;
        const chosen = show >= 1 && version === pick.chosen;
        const breaking = version === "1.4.0" || version === "2.0.0";
        return (
          <Chip
            key={version}
            x={box.x}
            y={y}
            w={box.w}
            h={18}
            size={8}
            text={version}
            tone={chosen ? tone : breaking ? "fail" : undefined}
            strong={chosen}
          />
        );
      })}
      {last ? (
        <path
          d={`M ${LEFT} ${y + 22} V ${y + 26} H ${last.x + last.w} V ${y + 22}`}
          fill="none"
          stroke={show >= 1 ? toneColor(tone) : WIRE}
          strokeWidth={1.2}
        />
      ) : null}
    </g>
  );
}

/**
 * The card loop: ^1.2.0 over a breaking change labelled 1.4.0 picks it (red), then the same change
 * labelled 2.0.0 stays outside the bracket and 1.3.1 is picked (blue).
 */
export function SemanticVersioningThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = time / THUMBNAIL.periodMs;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Row y={14} scenario="mislabel" show={share >= 0.2 ? 1 : 0} />
          <Row y={64} scenario="major" show={share >= 0.55 ? 1 : 0} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
