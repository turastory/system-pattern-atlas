import { COPY } from "@/entities/pattern/catalog/expand-contract/copy";
import {
  APPLIED,
  THUMB_PHASES,
  VERSION_COLOR,
  VERSION_INK,
} from "@/entities/pattern/catalog/expand-contract/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import type { VersionId } from "@/snippets/expand-contract/expandContract";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, PAPER, ROLE_FILL } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_800;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;

const TABLE = { x: 14, y: 10, w: 148, head: 16, rowH: 9, rows: 5 };
const NAME_X = TABLE.x + 30;
const FULL_X = TABLE.x + 88;
const COL_W = 54;

/**
 * The card loop over the recorded ec/phases timeline: full_name appears beside name and fills
 * up, the four app slots move from v1 through v2 and v3 to v4, and name disappears last.
 */
export function ExpandContractThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const runMs = Math.min(1, elapsed / PLAY_MS) * THUMB_PHASES.endMs;
  const isExpanded = runMs >= THUMB_PHASES.expandMs;
  const { fromMs, toMs } = THUMB_PHASES.backfill;
  const filled = runMs < fromMs ? 0 : Math.min(1, (runMs - fromMs) / Math.max(1, toMs - fromMs));
  const isDropped = runMs >= THUMB_PHASES.dropMs;
  const slots: VersionId[] = ["v1", "v1", "v1", "v1"];
  let next = 0;
  for (const deploy of THUMB_PHASES.deploys) {
    if (deploy.atMs > runMs) break;
    slots[next % 4] = deploy.to;
    next += 1;
  }
  const rowY = (i: number) => TABLE.y + TABLE.head + i * TABLE.rowH;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect
            x={TABLE.x}
            y={TABLE.y}
            width={TABLE.w}
            height={TABLE.head + TABLE.rows * TABLE.rowH}
            rx={3}
            fill={ROLE_FILL.store}
            stroke={INK}
            strokeWidth={0.8}
          />
          <Label
            x={TABLE.x + 4}
            y={TABLE.y + TABLE.head / 2}
            anchor="start"
            size={7.5}
            mono
            tone="on"
          >
            id
          </Label>
          {!isDropped ? (
            <g>
              <Label
                x={NAME_X}
                y={TABLE.y + TABLE.head / 2}
                anchor="start"
                size={7.5}
                mono
                tone="on"
              >
                name
              </Label>
              {Array.from({ length: TABLE.rows }, (_, i) => (
                <rect
                  key={i}
                  x={NAME_X}
                  y={rowY(i) + 2}
                  width={COL_W - 8}
                  height={4}
                  fill={FAINT}
                />
              ))}
            </g>
          ) : null}
          {isExpanded ? (
            <g>
              <Label
                x={FULL_X}
                y={TABLE.y + TABLE.head / 2}
                anchor="start"
                size={7.5}
                mono
                tone="probe"
              >
                full_name
              </Label>
              {Array.from({ length: TABLE.rows }, (_, i) => (
                <rect
                  key={i}
                  x={FULL_X}
                  y={rowY(i) + 2}
                  width={COL_W - 8}
                  height={4}
                  fill={i < Math.round(filled * TABLE.rows) || runMs >= toMs ? APPLIED : PAPER}
                  stroke={GRID}
                  strokeWidth={0.4}
                />
              ))}
            </g>
          ) : null}
          {Array.from({ length: TABLE.rows }, (_, i) => (
            <rect key={i} x={TABLE.x + 4} y={rowY(i) + 2} width={14} height={4} fill={GRID} />
          ))}
          {slots.map((version, i) => (
            <g key={i}>
              <rect
                x={TABLE.x + 10 + i * 36}
                y={86}
                width={28}
                height={14}
                rx={2}
                fill={VERSION_COLOR[version]}
              />
              <text
                x={TABLE.x + 24 + i * 36}
                y={93.5}
                fontSize={8}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={VERSION_INK[version]}
                className="font-mono"
              >
                {version}
              </text>
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
