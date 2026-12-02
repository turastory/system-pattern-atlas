import type { RecordedRun } from "@/entities/pattern/catalog/isolation-levels/replay";
import { COPY } from "@/entities/pattern/catalog/snapshot-isolation/copy";
import {
  runFor,
  type SimulationParams,
} from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import {
  liveOutcome,
  outcomeTone,
  sessionBlocked,
  shownView,
  snapshotBand,
  stepNote,
  stepTone,
  stepVerb,
  storeAt,
  waitSpans,
  type ChainVersion,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/snapshot-isolation/stage";
import { VERIFIED } from "@/entities/pattern/catalog/snapshot-isolation/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, StepBadge, TxLane } from "@/shared/sim/diagram";
import { GRID, INK, MUTED, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const BADGE_R = 8;
const FIRST_X = 58;
const LAST_X = 334;
const TABLE = { x: 176, top: 166, w: 336, rowH: 32 } as const;
const BOX = { x: 52, w: 34, h: 18, gap: 10 } as const;
const HOLD_MS = 2_200;

/** Lane heights by how many transactions the run has. */
function laneYs(count: number): readonly number[] {
  return count > 2 ? [50, 94, 138] : [60, 114];
}

/** Session names in name order, so T1 is always the top lane. */
function sessionsOf(run: RecordedRun): readonly string[] {
  return [...new Set(run.steps.map((step) => step.session))].toSorted();
}

function stepMsOf(run: RecordedRun): number {
  return Math.min(750, Math.round(6_600 / run.steps.length));
}

function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version} ${run.isolation}`);
}

function noteText(note: StepNote, copy: Copy, short: boolean): string {
  switch (note.kind) {
    case "read":
      return short ? note.value : copy.notes.read(note.value);
    case "set":
      return copy.notes.set(note.value);
    case "add":
      return copy.notes.add;
    case "wait":
      return copy.notes.wait;
    case "skip":
      return copy.notes.skip;
    case "error":
      return `ERROR ${note.code}`;
  }
}

function stepLine(run: RecordedRun, index: number, cursor: number, copy: Copy): string {
  const step = run.steps[index];
  if (!step) return "";
  const note = stepNote(step, shownView(run, index, cursor));
  const head = `${step.session} ${stepVerb(step)}`;
  return note ? `${head} ${noteText(note, copy, false)}` : head;
}

/**
 * The step issued last (or, when its session is still blocked, the statement it waits on), and
 * the waits that ended at this step.
 */
export function captionAt(run: RecordedRun, cursor: number, copy: Copy): string {
  const issued = cursor - 1;
  if (issued < 0) return "";
  const blockedOn =
    shownView(run, issued, cursor).kind === "pending"
      ? run.steps.findIndex(
          (step, index) =>
            step.session === run.steps[issued]?.session &&
            shownView(run, index, cursor).kind === "waiting",
        )
      : -1;
  const parts = [stepLine(run, blockedOn >= 0 ? blockedOn : issued, cursor, copy)];
  run.steps.forEach((step, index) => {
    if (index === issued || step.result === "skipped" || step.finishedAtStep !== cursor) return;
    parts.push(stepLine(run, index, cursor, copy));
  });
  return parts.join(", ");
}

export function outcomeText(outcome: LiveOutcome, copy: Copy): string {
  const name = copy.outcomes[outcome.kind];
  const sub = copy.outcomeSub;
  switch (outcome.kind) {
    case "first-updater":
      return `${name}: ${sub.firstUpdater(outcome.session, outcome.code, outcome.afterWait)}`;
    case "serialization":
      return `${name}: ${sub.serialization(outcome.session, outcome.code)}`;
    case "deadlock":
      return `${name}: ${sub.deadlock(outcome.session, outcome.code)}`;
    case "lost":
      return `${name}: ${sub.lost(outcome.state)}`;
    case "non-repeatable":
    case "repeatable":
      return `${name}: ${sub.reads(outcome.reads)}`;
    case "read-only":
      return `${name}: ${sub.readOnly(outcome.printed, outcome.state)}`;
    case "both":
      return `${name}: ${sub.both(outcome.state)}`;
    case "rolled-back":
      return `${name}: ${sub.rolledBack(outcome.state)}`;
    default:
      return name;
  }
}

function VersionBox({
  version,
  x,
  y,
}: {
  readonly version: ChainVersion;
  readonly x: number;
  readonly y: number;
}) {
  const state = version.mark === "lost" ? STATE.fail : version.mark === null ? null : STATE.block;
  const gone = version.status === "rolled-back";
  return (
    <g opacity={gone ? 0.45 : 1}>
      <rect
        x={x}
        y={y - BOX.h / 2}
        width={BOX.w}
        height={BOX.h}
        rx={3}
        fill={state ? state.soft : PAPER}
        stroke={state ? state.strong : version.status === "uncommitted" ? INK : WIRE}
        strokeWidth={state ? 1.3 : 1}
        strokeDasharray={version.status === "committed" ? undefined : "3 2"}
      />
      <text
        x={x + BOX.w / 2}
        y={y + 0.5}
        fontSize={10}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={state ? state.ink : INK}
        className="font-mono"
      >
        {version.value}
      </text>
    </g>
  );
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size and without
 * controls: each transaction's steps with its snapshot band, the versions of each row with the
 * transactions that would read them, a caption for the step just issued, and the outcome.
 */
export function SnapshotIsolationScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = runFor(params);
  const count = run.steps.length;
  const stepMs = stepMsOf(run);
  const period = stepMs * count + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ended = time >= stepMs * count;
  const cursor = ended ? count : Math.floor(time / stepMs) + 1;
  const progress = ended ? 1 : (time % stepMs) / stepMs;
  const sessions = sessionsOf(run);
  const ys = laneYs(sessions.length);
  const laneY = (session: string) => ys[sessions.indexOf(session)] ?? 0;
  const stepX = (n: number) => FIRST_X + ((n - 1) * (LAST_X - FIRST_X)) / (count - 1);
  const store = storeAt(run, cursor);
  const outcome = liveOutcome(run, cursor);
  const spans = waitSpans(run, cursor, progress);
  const tableH = store.rows.length * TABLE.rowH + 8;
  const rowY = (index: number) => TABLE.top + 16 + index * TABLE.rowH;
  const height = TABLE.top + tableH + 34;

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5}>
        {engineOf(run, copy)}
      </Label>
      {sessions.map((session) => {
        const band = snapshotBand(run, session, cursor, store.readView);
        if (!band) return null;
        const from = stepX(band.from) - BADGE_R - 3;
        return (
          <rect
            key={session}
            x={from}
            y={laneY(session) - BADGE_R - 3}
            width={stepX(band.to) + BADGE_R + 3 - from}
            height={(BADGE_R + 3) * 2}
            rx={BADGE_R + 3}
            fill={ROLE_FILL.store}
            stroke={GRID}
            strokeWidth={0.8}
          />
        );
      })}
      {sessions.map((session) => (
        <TxLane
          key={session}
          x={8}
          y={laneY(session)}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={11}
          tone={sessionBlocked(run, session, cursor) ? "block" : undefined}
        />
      ))}
      {spans.map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [stepX(span.from), laneY(span.session)],
            [stepX(span.to), laneY(span.session)],
          ]}
          tone="block"
          weight={4}
          dashed={span.open}
          arrow={false}
        />
      ))}
      {run.steps.map((step, index) => {
        const view = shownView(run, index, cursor);
        const tone = stepTone(view);
        const note = stepNote(step, view);
        const x = stepX(index + 1);
        const y = laneY(step.session);
        return (
          <g key={index}>
            {index + 1 === cursor && !ended ? (
              <circle cx={x} cy={y} r={BADGE_R + 4} fill="none" stroke={INK} strokeWidth={1.2} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={BADGE_R} tone={tone} />
            {note && note.kind !== "skip" ? (
              <Label
                x={x}
                y={y + BADGE_R + 13}
                size={9}
                weight={500}
                tone={tone === "block" ? "block" : tone === "idle" ? "idle" : "on"}
                mono
              >
                {noteText(note, copy, true)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Node x={TABLE.x} y={TABLE.top + tableH / 2} w={TABLE.w} h={tableH} radius={6} role="store" />
      {store.rows.map(({ name, versions }, rowIndex) => {
        const y = rowY(rowIndex);
        return (
          <g key={name}>
            <text
              x={24}
              y={y + 0.5}
              fontSize={11}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={MUTED}
              className="font-mono"
            >
              {name}
            </text>
            {versions.map((version, index) => {
              const x = BOX.x + index * (BOX.w + BOX.gap);
              return <VersionBox key={version.step} version={version} x={x} y={y} />;
            })}
            {(() => {
              const tags = store.readers.filter((reader) => reader.row === name);
              return tags.map((reader, at) => {
                const x = BOX.x + reader.version * (BOX.w + BOX.gap);
                const stacked = tags.slice(0, at).filter((t) => t.version === reader.version);
                return (
                  <g key={reader.session}>
                    <rect
                      x={x + stacked.length * 22}
                      y={y + BOX.h / 2 + 1}
                      width={20}
                      height={12}
                      rx={6}
                      fill={ROLE_FILL.store}
                      stroke={reader.aborted ? STATE.block.strong : GRID}
                      strokeWidth={0.8}
                    />
                    <text
                      x={x + stacked.length * 22 + 10}
                      y={y + BOX.h / 2 + 7.5}
                      fontSize={8}
                      fontWeight={700}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={INK}
                      className="font-mono"
                    >
                      {reader.session}
                    </text>
                  </g>
                );
              });
            })()}
          </g>
        );
      })}

      {ended ? (
        <Label x={WIDTH / 2} y={height - 12} size={11.5} weight={700} tone={outcomeTone(outcome)}>
          {outcomeText(outcome, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={height - 12} size={11} tone="on" mono>
          {captionAt(run, cursor, copy)}
        </Label>
      )}
    </Diagram>
  );
}
