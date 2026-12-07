import { COPY } from "@/entities/pattern/catalog/proxy/copy";
import { THUMBNAIL } from "@/entities/pattern/catalog/proxy/simulation";
import { travel } from "@/entities/pattern/catalog/proxy/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Point = [number, number];

const CLIENT: Point = [18, 56];
const PROXY: Point = [88, 56];
const STORE: Point = [151, 56];

/** Requests of one loop: when each travels, how far it goes, and how it comes back. */
const REQUESTS: readonly { from: number; to: number; reaches: "store" | "proxy"; tone: Tone }[] = [
  { from: 0.04, to: 0.3, reaches: "store", tone: "on" },
  { from: 0.34, to: 0.5, reaches: "proxy", tone: "probe" },
  { from: 0.54, to: 0.7, reaches: "proxy", tone: "probe" },
  { from: 0.74, to: 0.88, reaches: "proxy", tone: "fail" },
];

/**
 * The card loop: a client, a proxy, and a dashed outline for the real store. The first request
 * passes the proxy and the store is built when it arrives. The next two turn back at the proxy
 * (cache hits), and the last is refused there.
 */
export function ProxyThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = time / THUMBNAIL.periodMs;
  const first = REQUESTS[0];
  const built = first !== undefined && share >= (first.from + first.to) / 2;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <path d={`M${CLIENT[0]} 56H${STORE[0]}`} stroke={WIRE} strokeWidth={0.8} />
          <circle
            cx={CLIENT[0]}
            cy={CLIENT[1]}
            r={9}
            fill={ROLE_FILL.client}
            stroke={INK}
            strokeWidth={0.8}
          />
          <rect
            x={PROXY[0] - 16}
            y={38}
            width={32}
            height={36}
            rx={4}
            fill={ROLE_FILL.gate}
            stroke={INK}
            strokeWidth={0.8}
          />
          <rect
            x={STORE[0] - 15}
            y={34}
            width={30}
            height={44}
            rx={4}
            fill={built ? ROLE_FILL.store : "none"}
            stroke={built ? INK : WIRE}
            strokeWidth={0.8}
            strokeDasharray={built ? undefined : "3 3"}
          />
          {REQUESTS.map((request) => {
            const t = travel(share, request.from, request.to);
            if (t === undefined) return null;
            const turn = request.reaches === "store" ? STORE : PROXY;
            const end: Point = [turn[0] - (request.reaches === "store" ? 15 : 16), 56];
            const lane: Point[] = [CLIENT, end, CLIENT];
            if (request.tone === "fail" && t >= 0.5) return null;
            return (
              <Packet
                key={request.from}
                points={lane}
                t={t}
                r={4}
                tone={request.tone}
                mark={request.tone === "fail" ? "x" : undefined}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
