import { COPY } from "@/entities/pattern/catalog/reverse-proxy/copy";
import { ROUTED, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/reverse-proxy/simulation";
import { backendFill, legAt } from "@/entities/pattern/catalog/reverse-proxy/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CLIENT = { x: 14, y: 56 };
const PROXY = { x: 76, y: 56 };
const BACKEND = { a: { x: 150, y: 30 }, b: { x: 150, y: 82 } } as const;

/**
 * The card loop: the twelve HTTPS requests of the route run reach one proxy in turn, and each
 * goes on to app-a (top, ink) or app-b (bottom, grey) by its host and path.
 */
export function ReverseProxyThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const progress = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs);
  const arrived = { a: 0, b: 0 };
  for (const [index, request] of ROUTED.entries())
    if (legAt(index, ROUTED.length, progress) >= 2) arrived[request.backend] += 1;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["a", "b"] as const).map((backend) => (
            <line
              key={backend}
              x1={PROXY.x}
              y1={PROXY.y}
              x2={BACKEND[backend].x}
              y2={BACKEND[backend].y}
              stroke={WIRE}
            />
          ))}
          <line x1={CLIENT.x} y1={CLIENT.y} x2={PROXY.x} y2={PROXY.y} stroke={WIRE} />
          <circle cx={CLIENT.x} cy={CLIENT.y} r={7} fill={ROLE_FILL.client} stroke={WIRE} />
          <rect
            x={PROXY.x - 12}
            y={PROXY.y - 18}
            width={24}
            height={36}
            rx={3}
            fill={ROLE_FILL.gate}
            stroke={WIRE}
          />
          {(["a", "b"] as const).map((backend) => (
            <g key={backend}>
              <rect
                x={BACKEND[backend].x - 12}
                y={BACKEND[backend].y - 14}
                width={24}
                height={28}
                rx={3}
                fill={ROLE_FILL.service}
                stroke={WIRE}
              />
              {Array.from({ length: arrived[backend] }, (_, index) => (
                <rect
                  key={index}
                  x={BACKEND[backend].x - 9 + (index % 4) * 5}
                  y={BACKEND[backend].y - 10 + Math.floor(index / 4) * 5}
                  width={4}
                  height={4}
                  fill={backendFill(backend)}
                />
              ))}
            </g>
          ))}
          {ROUTED.map((request, index) => {
            const leg = legAt(index, ROUTED.length, progress);
            if (leg <= 0 || leg >= 2) return null;
            const [from, to, t] =
              leg < 1 ? [CLIENT, PROXY, leg] : [PROXY, BACKEND[request.backend], leg - 1];
            return (
              <circle
                key={index}
                cx={from.x + (to.x - from.x) * t}
                cy={from.y + (to.y - from.y) * t}
                r={3.2}
                fill={leg < 1 ? PAPER : backendFill(request.backend)}
                stroke={leg < 1 ? GRID : "none"}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
