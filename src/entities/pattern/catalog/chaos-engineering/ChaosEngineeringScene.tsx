import { COPY } from "@/entities/pattern/catalog/chaos-engineering/copy";
import {
  RECORDED,
  RUNS,
  type RecordedRun,
} from "@/entities/pattern/catalog/chaos-engineering/recordedRuns";
import {
  badInARow,
  checksAt,
  failedAt,
  RADIUS_RUNS,
  STEADY,
  successPct,
  verdictOf,
  type GroupName,
  type SceneId,
} from "@/entities/pattern/catalog/chaos-engineering/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function ChaosEngineeringScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "steady":
      return <GroupsScene {...props} run={RUNS.baseline} fault="none" />;
    case "disproved":
      return <GroupsScene {...props} run={RUNS.latencyBug5} fault="latency" />;
    case "fixed":
      return <GroupsScene {...props} run={RUNS.latencyFix5} fault="fixed" />;
    case "radius":
      return <RadiusScene {...props} />;
    case "abort":
      return <AbortScene {...props} />;
    case "workflow":
      return <WorkflowScene {...props} />;
  }
}

const VERDICT_TONE: Record<ReturnType<typeof verdictOf>, Tone> = {
  holds: "on",
  disproved: "fail",
  inconclusive: "block",
  "no-control": "block",
};

/* ---------- Chapters 1 to 3: control and experiment group side by side ---------- */

const STRIP_X = 112;
const CELLS = 20;
const CELL_W = 5;
const CELL_GAP = 1;

function GroupsScene({
  copy,
  share,
  ended,
  run,
  fault,
}: SceneProps & { readonly run: RecordedRun; readonly fault: "none" | "latency" | "fixed" }) {
  const height = fault === "fixed" ? 172 : 158;
  const { percent, delayMs, timeoutFixMs } = RECORDED.config;
  const shown = Math.min(CELLS, Math.floor(share * 1.15 * CELLS));
  const verdict = verdictOf(run);
  const rows: { readonly group: GroupName; readonly y: number }[] = [
    { group: "control", y: 48 },
    { group: "experiment", y: 100 },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.steadyRule(STEADY.minSuccess * 100, STEADY.maxP99Ms)}
      </Label>
      {rows.map(({ group, y }) => {
        const stats = run[group];
        const failed = stats.ok === 0;
        const fallback = group === "experiment" && run.experiment.fallbacks > 0;
        const cellTone: Tone = failed ? "fail" : fallback ? "block" : "on";
        const okTone: Tone = stats.ok / stats.requests >= STEADY.minSuccess ? "on" : "fail";
        const p99Tone: Tone = stats.p99Ms <= STEADY.maxP99Ms ? "on" : "fail";
        const tag =
          group === "control" || fault === "none"
            ? { text: copy.noFault, tone: "idle" as Tone }
            : fault === "latency"
              ? { text: copy.latency(delayMs), tone: "fail" as Tone }
              : { text: copy.fallbackTag(timeoutFixMs), tone: "block" as Tone };
        return (
          <g key={group}>
            <Label x={10} y={y} anchor="start" size={9.5} weight={700} tone="on">
              {group === "control" ? copy.control(percent) : copy.experiment(percent)}
            </Label>
            <rect
              x={STRIP_X - 3}
              y={y - 8}
              width={CELLS * (CELL_W + CELL_GAP) + 5}
              height={16}
              rx={2}
              fill="none"
              stroke={GRID}
            />
            {Array.from({ length: shown }, (_, i) => (
              <rect
                key={i}
                x={STRIP_X + i * (CELL_W + CELL_GAP)}
                y={y - 5}
                width={CELL_W}
                height={10}
                rx={1}
                fill={toneColor(cellTone)}
                fillOpacity={cellTone === "on" ? 0.55 : 0.85}
              />
            ))}
            <Label x={STRIP_X - 3} y={y + 17} anchor="start" size={8} tone={tag.tone}>
              {tag.text}
            </Label>
            {ended ? (
              <>
                <Label x={250} y={y - 5} anchor="start" size={10} mono weight={700} tone={okTone}>
                  {copy.success(successPct(stats))}
                </Label>
                <Label x={250} y={y + 9} anchor="start" size={10} mono tone={p99Tone}>
                  {copy.p99(stats.p99Ms)}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label
          x={WIDTH - 10}
          y={142}
          anchor="end"
          size={10.5}
          weight={700}
          tone={VERDICT_TONE[verdict]}
        >
          {copy.verdict[verdict]}
        </Label>
      ) : null}
      {ended && fault === "fixed" ? (
        <Label x={WIDTH - 10} y={158} anchor="end" size={8.5} tone="idle">
          {copy.alsoHeld}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: how far the failures reach ---------- */

const BAR_X = 96;
const BAR_W = 196;

function RadiusScene({ copy, share, ended }: SceneProps) {
  const height = 176;
  const { pool } = RECORDED.config;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {RADIUS_RUNS.map((name, index) => {
        const run = RUNS[name];
        const y = 24 + index * 48;
        const failed = failedAt(run, ended ? 1 : share * 1.15);
        const verdict = verdictOf(run);
        const controlFailed = run.control.requests - run.control.ok;
        return (
          <g key={name}>
            <Label x={10} y={y} anchor="start" size={9.5} weight={700} tone="on">
              {copy.radiusRows[name]}
            </Label>
            <rect x={BAR_X} y={y - 5} width={BAR_W} height={10} rx={2} fill="none" stroke={GRID} />
            <rect
              x={BAR_X}
              y={y - 5}
              width={(failed / run.all.requests) * BAR_W}
              height={10}
              rx={2}
              fill={toneColor("fail")}
              fillOpacity={0.85}
            />
            <Label x={BAR_X} y={y + 15} anchor="start" size={8.5} mono tone="fail">
              {copy.failedOf(failed, run.all.requests)}
            </Label>
            {ended ? (
              <Label
                x={BAR_X + BAR_W}
                y={y + 15}
                anchor="end"
                size={8.5}
                tone={verdict === "no-control" ? "block" : controlFailed > 0 ? "fail" : "idle"}
              >
                {verdict === "no-control"
                  ? copy.verdict["no-control"]
                  : copy.controlFailed(controlFailed, run.control.requests)}
              </Label>
            ) : null}
            {ended && name === "blackholeBug5" ? (
              <Label x={BAR_X} y={y + 28} anchor="start" size={8.5} tone="block">
                {`${copy.queue(run.maxQueue)}, ${copy.pool(pool)}`}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 5: the monitor aborts after failureThreshold bad checks ---------- */

const AXIS_X0 = 30;
const AXIS_X1 = 322;
const AXIS_S = 6;

function AbortScene({ copy, share, ended }: SceneProps) {
  const height = 168;
  const { done, aborted } = checksAt(ended ? 1 : share);
  const bad = badInARow();
  const xOf = (second: number) => AXIS_X0 + (second / AXIS_S) * (AXIS_X1 - AXIS_X0);
  const axisY = 66;
  const abortX = xOf(RUNS.blackholeBug5Abort.abortedAtS);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.checkCaption}
      </Label>
      <line x1={AXIS_X0} y1={axisY} x2={AXIS_X1} y2={axisY} stroke={GRID} strokeWidth={1.5} />
      <Label x={AXIS_X0} y={axisY + 30} size={8} tone="idle">
        {copy.second(0)}
      </Label>
      <Label x={AXIS_X1} y={axisY + 30} size={8} tone="idle">
        {copy.second(AXIS_S)}
      </Label>
      {RECORDED.checks.slice(0, done).map((check, i) => {
        const x = xOf(check.second);
        const count = bad[i] ?? 0;
        return (
          <g key={check.second}>
            <line x1={x} y1={axisY - 4} x2={x} y2={axisY + 4} stroke={toneColor("on")} />
            <Label x={x} y={axisY - 14} size={9} mono tone={count > 0 ? "fail" : "on"}>
              {copy.check(check.ok, check.finished)}
            </Label>
            <Label x={x} y={axisY + 15} size={8} tone={count > 0 ? "fail" : "idle"}>
              {copy.bad(count)}
            </Label>
          </g>
        );
      })}
      {aborted ? (
        <>
          <line
            x1={abortX + 13}
            y1={axisY - 6}
            x2={abortX + 13}
            y2={axisY + 6}
            stroke={toneColor("fail")}
            strokeWidth={2.5}
          />
          <Label x={abortX} y={axisY + 32} size={8.5} weight={700} tone="fail">
            {`${copy.aborted}, ${copy.failureThreshold(RECORDED.config.failureThreshold)}`}
          </Label>
        </>
      ) : null}
      {ended ? (
        <>
          <Label x={10} y={128} anchor="start" size={9.5} mono tone="fail">
            {copy.withoutAbort(RUNS.blackholeBug5.all.failed)}
          </Label>
          <Label x={10} y={146} anchor="start" size={9.5} mono weight={700} tone="on">
            {copy.withAbort(RUNS.blackholeBug5Abort.all.failed)}
          </Label>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: the experiment as a Chaos Mesh Workflow, checked by kubeconform ---------- */

function WorkflowScene({ copy, share, ended }: SceneProps) {
  const { broken } = RECORDED.validation;
  const height = 40 + (broken.length + 1) * 24;
  const shown = ended ? broken.length + 1 : Math.floor(share * 1.2 * (broken.length + 1));
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={14} anchor="start" size={9} tone="idle">
        {copy.kubeconform(RECORDED.kubeconform, RECORDED.chaosMesh)}
      </Label>
      {shown > 0 ? (
        <g>
          <Label x={10} y={36} anchor="start" size={9.5} mono weight={700} tone="on">
            {copy.workflowFile}
          </Label>
          <Label x={WIDTH - 10} y={36} anchor="end" size={9.5} weight={700} tone="on">
            {copy.valid}
          </Label>
        </g>
      ) : null}
      {broken.slice(0, Math.max(0, shown - 1)).map((row, i) => {
        const y = 60 + i * 24;
        return (
          <g key={row.name}>
            <Label x={10} y={y} anchor="start" size={9} mono tone="fail">
              {row.wrote}
            </Label>
            <Label x={10} y={y + 11} anchor="start" size={7.5} mono tone="idle">
              {row.path}
            </Label>
            <Label x={WIDTH - 10} y={y} anchor="end" size={9.5} weight={700} tone="fail">
              {copy.rejected}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}
