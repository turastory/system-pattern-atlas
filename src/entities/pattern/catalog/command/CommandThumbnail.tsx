import { COPY } from "@/entities/pattern/catalog/command/copy";
import { COMMAND_TYPES, INVOKERS } from "@/entities/pattern/catalog/command/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/command/simulation";
import { CHANGE_AT, cellTone, litCount } from "@/entities/pattern/catalog/command/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const invokerRow = (index: number) => 22 + index * 28;
const commandRow = (index: number) => 14 + index * 22;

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
 * The card loop: left, three invokers wired straight to the catalog; right, the same invokers
 * wired to a column of command objects in front of the catalog. A discount action is added; on
 * the left every invoker turns red, on the right only a new command cell appears.
 */
export function CommandThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const added = share >= CHANGE_AT;
  const lit = litCount(INVOKERS.length, share);
  const shownCommands = added ? COMMAND_TYPES.length : COMMAND_TYPES.length - 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {INVOKERS.map((invoker, index) => (
            <line
              key={invoker}
              x1={26}
              y1={invokerRow(index) + 6}
              x2={60}
              y2={56}
              stroke={index < lit ? toneColor("fail") : WIRE}
              strokeWidth={0.6}
            />
          ))}
          {INVOKERS.map((invoker, index) => (
            <Cell
              key={invoker}
              x={8}
              y={invokerRow(index)}
              w={18}
              role="client"
              tone={cellTone(true, index < lit)}
            />
          ))}
          <Cell x={60} y={30} w={18} h={52} role="store" tone={added ? "block" : undefined} />
          <line
            x1={88}
            y1={10}
            x2={88}
            y2={100}
            stroke={WIRE}
            strokeWidth={0.6}
            strokeDasharray="2 2"
          />
          {INVOKERS.map((invoker, index) => (
            <line
              key={invoker}
              x1={116}
              y1={invokerRow(index) + 6}
              x2={128}
              y2={56}
              stroke={WIRE}
              strokeWidth={0.6}
            />
          ))}
          {INVOKERS.map((invoker, index) => (
            <Cell
              key={invoker}
              x={98}
              y={invokerRow(index)}
              w={18}
              role="client"
              tone={cellTone(false, index < lit)}
            />
          ))}
          {COMMAND_TYPES.slice(0, shownCommands).map((type, index) => (
            <Cell
              key={type}
              x={128}
              y={commandRow(index)}
              w={18}
              role="worker"
              tone={type === "apply-discount" ? "fail" : undefined}
            />
          ))}
          <line x1={146} y1={56} x2={152} y2={56} stroke={WIRE} strokeWidth={0.6} />
          <Cell x={152} y={30} w={16} h={52} role="store" tone={added ? "block" : undefined} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
