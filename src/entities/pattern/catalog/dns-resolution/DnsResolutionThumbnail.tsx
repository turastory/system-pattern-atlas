import { COPY } from "@/entities/pattern/catalog/dns-resolution/copy";
import { RECORDED } from "@/entities/pattern/catalog/dns-resolution/recordedRuns";
import { digOf, ROLES, upstreamOf } from "@/entities/pattern/catalog/dns-resolution/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The card replays the recorded cold lookup, then the same name answered from the cache. */
const COLD = digOf(RECORDED, "cold");
const QUERIES = upstreamOf(RECORDED, "cold");
/** Card ms per recorded ms of the cold lookup. */
const SLOW = 18;
const COLD_MS = (COLD[2] + 20) * SLOW;
const WARM_MS = 1_400;
const LENGTH = COLD_MS + WARM_MS;
const HOLD_MS = 1_200;
const SERVER_Y = [6, 40, 74] as const;
const SHORT = ["root", "TLD", "auth"] as const;

/**
 * The card loop: the resolver walks root, TLD and authoritative server for api.app.test, then
 * answers the same name again from its cache without asking anyone.
 */
export function DnsResolutionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const at = Math.min(time, COLD_MS) / SLOW - 20;
  const warm = time >= COLD_MS;
  const last = QUERIES.filter((query) => query[0] <= at).at(-1);
  const answered = at >= COLD[2];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect x={4} y={42} width={30} height={26} rx={5} fill={ROLE_FILL.client} stroke={INK} />
          <Label x={19} y={55} size={8} tone="on">
            app
          </Label>
          <rect
            x={52}
            y={38}
            width={50}
            height={34}
            rx={6}
            fill={ROLE_FILL.cache}
            stroke={warm ? toneColor("probe") : INK}
            strokeWidth={warm ? 1.8 : 1}
          />
          <Label x={77} y={49} size={8} tone="on">
            DNS
          </Label>
          <Label x={77} y={62} size={9} weight={700} mono tone={answered ? "on" : "idle"}>
            {answered ? "api" : "-"}
          </Label>
          <Lane
            points={[
              [34, 55],
              [52, 55],
            ]}
            tone={warm ? "probe" : "on"}
            weight={warm ? 1.6 : 1}
          />
          {ROLES.map((role, index) => {
            const active = !warm && !answered && last?.[1] === index;
            const done = QUERIES.some((query) => query[1] === index && query[0] <= at);
            const y = SERVER_Y[index] ?? 0;
            return (
              <g key={role}>
                <Lane
                  points={[
                    [102, 55],
                    [128, y + 15],
                  ]}
                  tone={warm ? "idle" : active ? "probe" : done ? "on" : "idle"}
                  weight={active ? 1.8 : 1}
                  arrow={false}
                />
                <rect
                  x={128}
                  y={y}
                  width={44}
                  height={30}
                  rx={5}
                  fill={ROLE_FILL.store}
                  stroke={active ? toneColor("probe") : INK}
                  strokeWidth={active ? 1.8 : 1}
                />
                <Label x={150} y={y + 15} size={8.5} weight={600} tone="on">
                  {SHORT[index]}
                </Label>
              </g>
            );
          })}
          <Label x={52} y={92} anchor="start" size={9} mono tone={warm ? "probe" : "on"}>
            {warm ? "0 ms" : `${Math.max(0, Math.round(Math.min(at, COLD[2])))} ms`}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
