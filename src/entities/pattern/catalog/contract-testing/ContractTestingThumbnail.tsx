import { COPY } from "@/entities/pattern/catalog/contract-testing/copy";
import { RELEASES } from "@/entities/pattern/catalog/contract-testing/recordedRuns";
import {
  passed,
  THUMBNAIL,
  verifiedBy,
} from "@/entities/pattern/catalog/contract-testing/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: the pact file moves from order-web to order-api's build, then releases v1 to v4
 * are verified one by one and v2 turns red.
 */
export function ContractTestingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  const fileT = Math.min(1, share / 0.3);
  const verified = verifiedBy(Math.max(0, (share - 0.3) / 0.65));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect x={8} y={14} width={34} height={22} rx={3} fill={ROLE_FILL.client} stroke={INK} />
          <rect x={134} y={14} width={34} height={22} rx={3} fill={ROLE_FILL.gate} stroke={INK} />
          <rect
            x={46 + fileT * 62}
            y={18}
            width={22}
            height={14}
            rx={2}
            fill={ROLE_FILL.store}
            stroke={INK}
          />
          {RELEASES.map((release, i) => {
            const done = verified.includes(release);
            const ok = passed(release, "pact_verify");
            const x = 8 + i * 41;
            const tone = ok ? "probe" : "fail";
            return (
              <g key={release}>
                <rect
                  x={x}
                  y={62}
                  width={35}
                  height={26}
                  rx={3}
                  fill={done ? toneColor(tone) : ROLE_FILL.service}
                  fillOpacity={done ? 0.25 : 1}
                  stroke={done ? toneColor(tone) : INK}
                  strokeOpacity={done ? 1 : 0.35}
                />
                <Label
                  x={x + 17.5}
                  y={75}
                  size={9}
                  mono
                  weight={700}
                  tone={done ? (ok ? "on" : "fail") : "idle"}
                >
                  {release}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
