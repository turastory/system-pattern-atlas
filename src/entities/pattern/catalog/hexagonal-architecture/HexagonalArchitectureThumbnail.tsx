import { COPY } from "@/entities/pattern/catalog/hexagonal-architecture/copy";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/hexagonal-architecture/recordedRuns";
import {
  adapterCentre,
  callPath,
  hexagonPoints,
  portAt,
  type HexLayout,
} from "@/entities/pattern/catalog/hexagonal-architecture/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Glyph, Packet } from "@/shared/sim/diagram";
import { pathD } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const LAYOUT: HexLayout = { cx: 88, cy: 56, r: 36, gap: 8 };
const W = 30;
const H = 20;
const DRIVER_ROLE: Record<string, Role> = { test: "worker", http: "client", cli: "gate" };
const DRIVER_GLYPH = { test: "worker", http: "client", cli: "service" } as const;
const STORE_ROLE: Record<string, Role> = { memory: "cache", sqlite: "store", file: "queue" };
const STORE_GLYPH = { memory: "cache", sqlite: "database", file: "queue" } as const;

/**
 * The card loop: one call goes through the hexagon per beat. The driving adapter on the left and
 * the storage adapter on the right change every beat; the hexagon in the middle never does.
 */
export function HexagonalArchitectureThumbnail() {
  const copy = COPY[useLocale()];
  const { beats, beatMs, stillAtMs } = THUMBNAIL_SCENARIO;
  const time = useLoopTime(beats.length * beatMs, stillAtMs);
  const index = Math.min(beats.length - 1, Math.floor(time / beatMs));
  const beat = beats[index] ?? beats[0];
  const local = (time - index * beatMs) / beatMs;
  const slide = Math.min(1, local / 0.15);
  const path = callPath(LAYOUT, "left", ["rightTop"]);
  const [dx, dy] = adapterCentre(LAYOUT, "left", W);
  const [sx, sy] = adapterCentre(LAYOUT, "rightTop", W);
  const storePort = portAt(LAYOUT, "rightTop").at;
  const driverPort = portAt(LAYOUT, "left").at;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        <path
          d={`${pathD(hexagonPoints(LAYOUT))}Z`}
          fill={ROLE_FILL.service}
          stroke={INK}
          strokeWidth={1}
        />
        <circle cx={LAYOUT.cx} cy={LAYOUT.cy} r={6} fill="none" stroke={INK} strokeWidth={1} />
        <path
          d={`M${driverPort[0]} ${driverPort[1]}H${dx + W / 2}`}
          stroke={INK}
          strokeWidth={0.8}
        />
        <path d={`M${storePort[0]} ${storePort[1]}H${sx - W / 2}`} stroke={INK} strokeWidth={0.8} />
        <g opacity={slide} transform={`translate(${(1 - slide) * -8} 0)`}>
          <rect
            x={dx - W / 2}
            y={dy - H / 2}
            width={W}
            height={H}
            rx={4}
            fill={ROLE_FILL[DRIVER_ROLE[beat.driver] ?? "client"]}
            stroke={INK}
            strokeWidth={0.9}
          />
          <Glyph kind={DRIVER_GLYPH[beat.driver]} x={dx} y={dy} scale={0.55} />
        </g>
        <g opacity={slide} transform={`translate(${(1 - slide) * 8} 0)`}>
          <rect
            x={sx - W / 2}
            y={sy - H / 2}
            width={W}
            height={H}
            rx={4}
            fill={ROLE_FILL[STORE_ROLE[beat.store] ?? "store"]}
            stroke={INK}
            strokeWidth={0.9}
          />
          <Glyph kind={STORE_GLYPH[beat.store]} x={sx} y={sy} scale={0.55} />
        </g>
        {local > 0.15 ? (
          <Packet points={path} t={Math.min(1, (local - 0.15) / 0.75)} r={2.6} />
        ) : null}
      </Diagram>
    </ThumbStage>
  );
}
