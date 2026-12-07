import { COPY } from "@/entities/pattern/catalog/incident-severity/copy";
import { LevelChip } from "@/entities/pattern/catalog/incident-severity/LevelChip";
import {
  CLASSIFIED,
  ESCALATION,
  escalationAt,
  RANGE,
  rangeLevels,
  rowsShown,
} from "@/entities/pattern/catalog/incident-severity/simulation";
import { levelTone } from "@/entities/pattern/catalog/incident-severity/stage";
import {
  SCENE_RUN_MS,
  type SeverityScene,
} from "@/entities/pattern/catalog/incident-severity/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import {
  levelName,
  receiversOf,
  responseOf,
  type Level,
} from "@/snippets/incident-severity/severity";

const WIDTH = 352;
const HEIGHT = 222;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/**
 * One fixed run, looping with no controls. Table scenes add the eight incidents one by one with
 * their levels (and responses); the range scene widens an estimate across the majority line;
 * the escalation scene plays an incident whose impact grows and whose level follows.
 */
export function IncidentSeverityScene({ scene }: { readonly scene: SeverityScene }) {
  const copy = COPY[useLocale()];
  const runMs = SCENE_RUN_MS[scene.kind];
  const time = Math.min(useLoopTime(runMs + HOLD_MS, runMs), runMs);
  const ended = time >= runMs;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene.kind === "table" ? (
        <Table copy={copy} columns={scene.columns} ms={time} ended={ended} />
      ) : scene.kind === "range" ? (
        <Range copy={copy} progress={time / runMs} ended={ended} />
      ) : (
        <Escalation copy={copy} minute={(time / runMs) * ESCALATION.untilMin} />
      )}
    </Diagram>
  );
}

const COL = { name: 12, pdLevel: 158, pdResponse: 212, atlLevel: 270, atlResponse: 322 } as const;
const ROW0 = 50;
const ROW_GAP = 19;

function Table({
  copy,
  columns,
  ms,
  ended,
}: {
  readonly copy: Copy;
  readonly columns: "pagerduty" | "pagerduty-response" | "both";
  readonly ms: number;
  readonly ended: boolean;
}) {
  const shown = CLASSIFIED.slice(0, rowsShown(ms));
  const withResponse = columns !== "pagerduty";
  const both = columns === "both";
  const differs = CLASSIFIED.filter((row) => row.pagingDiffers).length;
  const same = CLASSIFIED.filter((row) => row.pagerduty === row.atlassian).length;
  return (
    <g>
      <Label x={COL.name} y={16} anchor="start" size={10}>
        {copy.header.incident}
      </Label>
      <Label
        x={withResponse ? (COL.pdLevel + COL.pdResponse) / 2 : COL.pdLevel}
        y={16}
        size={10}
        tone="on"
      >
        PagerDuty
      </Label>
      {both ? (
        <Label x={(COL.atlLevel + COL.atlResponse) / 2} y={16} size={10} tone="on">
          Atlassian
        </Label>
      ) : null}
      <Label x={COL.pdLevel} y={31} size={9}>
        {copy.header.level}
      </Label>
      {withResponse ? (
        <Label x={COL.pdResponse} y={31} size={9}>
          {copy.header.response}
        </Label>
      ) : null}
      {both ? (
        <>
          <Label x={COL.atlLevel} y={31} size={9}>
            {copy.header.level}
          </Label>
          <Label x={COL.atlResponse} y={31} size={9}>
            {copy.header.response}
          </Label>
        </>
      ) : null}
      <path d={`M${COL.name} 39H${WIDTH - 8}`} stroke={GRID} strokeWidth={1} />
      {shown.map((row, index) => {
        const y = ROW0 + index * ROW_GAP;
        const pd = responseOf("pagerduty", row.pagerduty);
        const atl = responseOf("atlassian", row.atlassian);
        return (
          <g key={row.id}>
            {both && row.pagingDiffers ? (
              <rect
                x={COL.name - 6}
                y={y - ROW_GAP / 2 + 1}
                width={WIDTH - COL.name}
                height={ROW_GAP - 2}
                rx={3}
                fill={STATE.block.soft}
              />
            ) : null}
            <Label x={COL.name} y={y} anchor="start" size={10} tone="on">
              {copy.incident[row.id]}
            </Label>
            <LevelChip
              x={COL.pdLevel}
              y={y}
              text={levelName("pagerduty", row.pagerduty)}
              tone={levelTone("pagerduty", row.pagerduty)}
            />
            {withResponse ? (
              <Label x={COL.pdResponse} y={y} size={9}>
                {copy.response[pd.channel]}
              </Label>
            ) : null}
            {both ? (
              <>
                <LevelChip
                  x={COL.atlLevel}
                  y={y}
                  text={levelName("atlassian", row.atlassian)}
                  tone={levelTone("atlassian", row.atlassian)}
                />
                <Label x={COL.atlResponse} y={y} size={9}>
                  {copy.response[atl.channel]}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      <Label
        x={WIDTH - 10}
        y={HEIGHT - 12}
        anchor="end"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 400}
        tone={ended && both ? "block" : "on"}
      >
        {ended && both
          ? `${copy.sameLevel(same, CLASSIFIED.length)}, ${copy.differs(differs)}`
          : copy.rowsCaption(shown.length, CLASSIFIED.length)}
      </Label>
    </g>
  );
}

const AXIS = { x: 40, w: 280, y: 112 } as const;

function Range({
  copy,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly progress: number;
  readonly ended: boolean;
}) {
  const x = (share: number) => AXIS.x + share * AXIS.w;
  const mid = (RANGE.low + RANGE.high) / 2;
  const open = Math.min(1, progress / 0.6);
  const low = mid - (mid - RANGE.low) * open;
  const high = mid + (RANGE.high - mid) * open;
  const levels = rangeLevels();
  const showEnds = open >= 1;
  const name = (level: Level) => levelName("pagerduty", level);
  return (
    <g>
      <Label x={AXIS.x} y={AXIS.y + 26} anchor="start" size={9}>
        {copy.range.axis}
      </Label>
      <path d={`M${AXIS.x} ${AXIS.y}H${AXIS.x + AXIS.w}`} stroke={WIRE} strokeWidth={1.2} />
      {[0, 0.25, 0.5, 0.75, 1].map((share) => (
        <Label key={share} x={x(share)} y={AXIS.y + 12} size={9} mono>
          {`${share * 100}%`}
        </Label>
      ))}
      <path
        d={`M${x(0.5)} ${AXIS.y - 52}V${AXIS.y + 4}`}
        stroke={toneColor("fail")}
        strokeWidth={1}
        strokeDasharray="3 2"
      />
      <Label x={x(0.5)} y={AXIS.y - 60} size={9} tone="fail">
        {copy.range.majority}
      </Label>
      <rect
        x={x(low)}
        y={AXIS.y - 20}
        width={Math.max(2, x(high) - x(low))}
        height={12}
        rx={3}
        fill={STATE.probe.soft}
        stroke={toneColor("probe")}
      />
      <Label x={x(RANGE.high) + 8} y={AXIS.y - 46} anchor="start" size={9} tone="probe">
        {copy.range.estimate}
      </Label>
      {showEnds ? (
        <>
          <LevelChip
            x={x(RANGE.low) - 26}
            y={AXIS.y - 14}
            text={name(levels.low)}
            tone={levelTone("pagerduty", levels.low)}
          />
          <LevelChip
            x={x(RANGE.high) + 26}
            y={AXIS.y - 14}
            text={name(levels.high)}
            tone={levelTone("pagerduty", levels.high)}
          />
          <Label x={x(RANGE.low) - 26} y={AXIS.y - 32} size={9} mono>
            {`${RANGE.low * 100}%`}
          </Label>
          <Label x={x(RANGE.high) + 26} y={AXIS.y - 32} size={9} mono>
            {`${RANGE.high * 100}%`}
          </Label>
        </>
      ) : null}
      {ended ? (
        <>
          <LevelChip
            x={WIDTH / 2}
            y={172}
            w={60}
            h={20}
            size={11}
            text={name(levels.chosen)}
            tone={levelTone("pagerduty", levels.chosen)}
          />
          <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={12} weight={700} tone="fail">
            {`${copy.range.chosen(name(levels.chosen))}, ${copy.response[responseOf("pagerduty", levels.chosen).channel]}`}
          </Label>
        </>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={11} tone="on">
          {copy.range.growing}
        </Label>
      )}
    </g>
  );
}

const CHART = { x: 40, w: 290, top: 30, bottom: 118 } as const;
const BAND_Y = 146;

function Escalation({ copy, minute }: { readonly copy: Copy; readonly minute: number }) {
  const state = escalationAt(minute);
  const x = (m: number) =>
    CHART.x + (Math.min(m, ESCALATION.untilMin) / ESCALATION.untilMin) * CHART.w;
  const y = (share: number) => CHART.bottom - share * (CHART.bottom - CHART.top);
  const points: string[] = [];
  for (let m = 0; m <= minute; m += 0.5)
    points.push(`${points.length === 0 ? "M" : "L"}${x(m)} ${y(escalationAt(m).blockedShare)}`);
  const steps = ESCALATION.steps.filter((step) => step.atMin <= minute);
  const current = state.changes.at(-1);
  return (
    <g>
      <Label x={CHART.x} y={CHART.top - 14} anchor="start" size={9}>
        {copy.escalation.axis}
      </Label>
      <path d={`M${CHART.x} ${CHART.bottom}H${CHART.x + CHART.w}`} stroke={WIRE} strokeWidth={1} />
      <path
        d={`M${CHART.x} ${y(0.5)}H${CHART.x + CHART.w}`}
        stroke={toneColor("fail")}
        strokeWidth={1}
        strokeDasharray="3 2"
      />
      <Label x={CHART.x - 4} y={y(0.5)} anchor="end" size={9} mono tone="fail">
        50%
      </Label>
      <Label x={CHART.x - 4} y={y(1)} anchor="end" size={9} mono>
        100%
      </Label>
      <Label x={CHART.x - 4} y={y(0)} anchor="end" size={9} mono>
        0%
      </Label>
      <path
        d={points.join("")}
        fill="none"
        stroke={toneColor("on")}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {steps.map((step, index) => {
        const next = ESCALATION.steps[index + 1]?.atMin ?? ESCALATION.untilMin;
        const to = Math.min(next, minute);
        const level = state.changes[index]?.level ?? 4;
        return (
          <g key={step.atMin}>
            <rect
              x={x(step.atMin) + 1}
              y={BAND_Y - 9}
              width={Math.max(0, x(to) - x(step.atMin) - 2)}
              height={18}
              rx={3}
              fill={(() => {
                const tone = levelTone("pagerduty", level);
                return tone === "idle" || tone === "on" ? GRID : STATE[tone].soft;
              })()}
            />
            {x(to) - x(step.atMin) >= 48 ? (
              <LevelChip
                x={x(step.atMin) + 24}
                y={BAND_Y}
                text={levelName("pagerduty", level)}
                tone={levelTone("pagerduty", level)}
              />
            ) : null}
          </g>
        );
      })}
      {[0, 10, 20, 30, 40].map((m) => (
        <Label key={m} x={x(m)} y={BAND_Y + 20} size={9} mono>
          {copy.escalation.minute(m)}
        </Label>
      ))}
      {current ? (
        <Label x={WIDTH - 10} y={HEIGHT - 12} anchor="end" size={11} tone="on">
          {copy.escalation.step(
            levelName("pagerduty", current.level),
            receiversOf(current.level).join(", "),
          )}
        </Label>
      ) : null}
    </g>
  );
}
