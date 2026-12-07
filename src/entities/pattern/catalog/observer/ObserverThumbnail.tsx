import { COPY } from "@/entities/pattern/catalog/observer/copy";
import { ADDED, DEPENDENTS } from "@/entities/pattern/catalog/observer/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/observer/simulation";
import { CHANGE_AT, litCount } from "@/entities/pattern/catalog/observer/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const rowOf = (index: number) => 14 + index * 22;
const MID = 50;

function Cell(props: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h?: number;
  readonly role: Role;
  readonly tone?: Tone;
}) {
  const { x, y, w, h = 12, role, tone } = props;
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={2}
      fill={tone ? toneColor(tone) : ROLE_FILL[role]}
      fillOpacity={tone ? 0.3 : 1}
      stroke={tone ? toneColor(tone) : INK}
      strokeWidth={0.8}
    />
  );
}

/**
 * The card loop: left, orders wired to the three dependents it imports; right, orders with a
 * subscriber list. An invoice dependent joins both sides; on the left orders turns red, on the
 * right it stays blue and only the new subscriber appears.
 */
export function ObserverThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const joined = share >= CHANGE_AT;
  const settled = litCount(2, share) > 1;
  const all = joined ? [...DEPENDENTS, ADDED] : [...DEPENDENTS];
  const toneOf = (name: string, tone: Tone): Tone | undefined =>
    name === ADDED ? tone : undefined;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {all.map((name, index) => (
            <line
              key={name}
              x1={28}
              y1={MID}
              x2={60}
              y2={rowOf(index) + 6}
              stroke={name === ADDED ? toneColor("fail") : WIRE}
              strokeWidth={0.8}
            />
          ))}
          <Cell
            x={8}
            y={MID - 14}
            w={20}
            h={28}
            role="service"
            tone={settled ? "fail" : undefined}
          />
          {all.map((name, index) => (
            <Cell
              key={name}
              x={60}
              y={rowOf(index)}
              w={18}
              role="worker"
              tone={toneOf(name, "fail")}
            />
          ))}
          <line
            x1={88}
            y1={8}
            x2={88}
            y2={104}
            stroke={WIRE}
            strokeWidth={0.6}
            strokeDasharray="2 2"
          />
          {all.map((name, index) => (
            <line
              key={name}
              x1={150}
              y1={rowOf(index) + 6}
              x2={126}
              y2={rowOf(index) + 6}
              stroke={name === ADDED ? toneColor("probe") : WIRE}
              strokeWidth={0.8}
            />
          ))}
          <Cell x={98} y={10} w={28} h={86} role="service" tone={settled ? "probe" : undefined} />
          {all.map((name, index) => (
            <rect
              key={name}
              x={102}
              y={rowOf(index) + 4}
              width={20}
              height={4}
              rx={1}
              fill={name === ADDED ? toneColor("probe") : INK}
              fillOpacity={0.6}
            />
          ))}
          {all.map((name, index) => (
            <Cell
              key={name}
              x={150}
              y={rowOf(index)}
              w={18}
              role="worker"
              tone={toneOf(name, "probe")}
            />
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
