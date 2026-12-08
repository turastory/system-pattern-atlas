import { COPY } from "@/entities/pattern/catalog/continuous-integration/copy";
import {
  RECORDED,
  type BuildRun,
} from "@/entities/pattern/catalog/continuous-integration/recordedRuns";
import {
  CALLER_DAYS,
  conflictLines,
  DAYS,
  DEVS,
  EDGE_TEST_DAY,
  foundOn,
  LINE_MOVED_DAY,
  mergeOf,
  RENAME_DAY,
  run,
  staleCallSites,
  type Mode,
  type SceneId,
} from "@/entities/pattern/catalog/continuous-integration/simulation";
import { dayAt, dayX } from "@/entities/pattern/catalog/continuous-integration/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_400;
const HOLD_MS = 2_400;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function ContinuousIntegrationScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "weekly":
      return <LanesScene {...props} mode="weekly" />;
    case "daily":
      return <LanesScene {...props} mode="daily" />;
    case "semantic":
      return <SemanticScene {...props} />;
    case "gate":
      return <GateScene {...props} />;
    case "untested":
      return <UntestedScene {...props} />;
  }
}

function Summary({
  text,
  tone,
  y,
}: {
  readonly text: string;
  readonly tone: Tone;
  readonly y: number;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

function Box({
  x,
  y,
  w,
  h,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone?: Tone;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={4}
      fill={state ? toneColor(tone) : ROLE_FILL.worker}
      fillOpacity={state ? 0.2 : 1}
      stroke={state ? toneColor(tone) : INK}
      strokeWidth={state ? 1.3 : 0.8}
    />
  );
}

/* ---------- Chapters 1 and 2: the same week merged late or daily ---------- */

const X0 = 58;
const X1 = WIDTH - 40;

function DayAxis({
  copy,
  y,
  upTo,
}: {
  readonly copy: Copy;
  readonly y: number;
  readonly upTo: number;
}) {
  return (
    <g>
      {DAYS.map((day) => (
        <Label key={day} x={dayX(day, X0, X1)} y={y} size={8.5} tone={day <= upTo ? "on" : "idle"}>
          {copy.day(day)}
        </Label>
      ))}
    </g>
  );
}

function LanesScene({ copy, share, ended, mode }: SceneProps & { readonly mode: Mode }) {
  const day = dayAt(share);
  const laneY = (index: number) => 40 + index * 30;
  const mainY = laneY(DEVS.length) + 6;
  const { summary, branches } = run(mode);
  const height = 236;
  const mergedBy = (d: number) => (mode === "daily" ? d < day : day > 5);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={700} tone="block">
        {mode === "daily" ? copy.daily : copy.weekly}
      </Label>
      <DayAxis copy={copy} y={26} upTo={day} />
      {DEVS.map((dev, index) => (
        <g key={dev}>
          <Label x={12} y={laneY(index)} anchor="start" size={9} mono weight={600} tone="on">
            {dev}
          </Label>
          <line
            x1={X0 - 12}
            y1={laneY(index)}
            x2={X1 + 12}
            y2={laneY(index)}
            stroke={WIRE}
            strokeWidth={0.6}
          />
        </g>
      ))}
      <Label x={12} y={mainY} anchor="start" size={9} mono weight={700} tone="on">
        {copy.main}
      </Label>
      <line x1={X0 - 12} y1={mainY} x2={X1 + 12} y2={mainY} stroke={INK} strokeWidth={1.4} />
      {DAYS.map((d) =>
        DEVS.map((dev, index) => {
          if (d >= day) return null;
          const x = dayX(d, X0, X1);
          const y = laneY(index);
          const branch = branches.find((b) => b.day === d && b.dev === dev);
          const merge = mergeOf(mode, d, dev);
          const merged = merge !== undefined && mergedBy(d);
          const lines = merge && merged ? conflictLines(merge) : 0;
          const offset = (index - 1.5) * 3;
          return (
            <g key={`${d}-${dev}`}>
              {merged ? (
                <line
                  x1={x + offset}
                  y1={y}
                  x2={x + offset}
                  y2={mainY}
                  stroke={lines > 0 ? toneColor("fail") : toneColor("probe")}
                  strokeWidth={lines > 0 ? 1.6 : 0.8}
                  strokeOpacity={0.7}
                />
              ) : null}
              <circle
                cx={x}
                cy={y}
                r={4.5}
                fill={toneColor(branch?.green === false ? "fail" : "probe")}
                fillOpacity={0.35}
                stroke={toneColor(branch?.green === false ? "fail" : "probe")}
              />
              {lines > 0 ? (
                <Label x={x + 8} y={y - 7} anchor="start" size={8} mono weight={700} tone="fail">
                  {copy.lines(lines)}
                </Label>
              ) : null}
            </g>
          );
        }),
      )}
      {mode === "weekly" ? (
        <Label x={X0 - 12} y={mainY + 16} anchor="start" size={8.5} tone="probe">
          {`${copy.branchGreen} ${summary.greenBranchBuilds}/${summary.branchBuilds}`}
        </Label>
      ) : null}
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={(mode === "daily" ? copy.dailySummary : copy.weeklySummary)(
            summary.merges,
            summary.conflictedMerges,
            summary.lines,
          )}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: conflicts git does not see ---------- */

function Mark({
  x,
  y,
  tone,
  shape = "dot",
}: {
  readonly x: number;
  readonly y: number;
  readonly tone: Tone;
  readonly shape?: "dot" | "square";
}) {
  return shape === "dot" ? (
    <circle cx={x} cy={y} r={4} fill={toneColor(tone)} fillOpacity={0.4} stroke={toneColor(tone)} />
  ) : (
    <rect
      x={x - 4}
      y={y - 4}
      width={8}
      height={8}
      rx={1}
      fill={toneColor(tone)}
      fillOpacity={0.4}
      stroke={toneColor(tone)}
    />
  );
}

/** "found on day N": left-aligned early in the week, right-aligned late, so it stays inside. */
function Found({ x, y, text }: { readonly x: number; readonly y: number; readonly text: string }) {
  const late = x > WIDTH / 2;
  return (
    <Label
      x={late ? x + 6 : x - 6}
      y={y}
      anchor={late ? "end" : "start"}
      size={8}
      weight={700}
      tone="fail"
    >
      {text}
    </Label>
  );
}

function SemanticPanel({
  copy,
  mode,
  top,
  day,
}: {
  readonly copy: Copy;
  readonly mode: Mode;
  readonly top: number;
  readonly day: number;
}) {
  const vet = foundOn(mode, "Vet");
  const test = foundOn(mode, "Test");
  const staleDays = CALLER_DAYS.filter((d) => mode === "weekly" || d <= vet);
  const rowA = top + 22;
  const rowB = top + 50;
  const show = (d: number) => d < day;
  return (
    <g>
      <Label x={12} y={top + 6} anchor="start" size={9.5} weight={700} tone="block">
        {mode === "daily" ? copy.daily : copy.weekly}
      </Label>
      <line x1={X0 - 12} y1={rowA} x2={X1 + 12} y2={rowA} stroke={WIRE} strokeWidth={0.6} />
      <line x1={X0 - 12} y1={rowB} x2={X1 + 12} y2={rowB} stroke={WIRE} strokeWidth={0.6} />
      <Label x={12} y={rowA} anchor="start" size={8.5} tone="on">
        {copy.rowRename}
      </Label>
      <Label x={12} y={rowB} anchor="start" size={8.5} tone="on">
        {copy.rowLine}
      </Label>
      {show(RENAME_DAY) ? (
        <Mark x={dayX(RENAME_DAY, X0, X1) - 6} y={rowA} tone="block" shape="square" />
      ) : null}
      {staleDays.filter(show).map((d) => (
        <Mark key={d} x={dayX(d, X0, X1) + 6} y={rowA} tone="fail" />
      ))}
      {show(EDGE_TEST_DAY) ? (
        <Mark x={dayX(EDGE_TEST_DAY, X0, X1)} y={rowB} tone="block" shape="square" />
      ) : null}
      {show(LINE_MOVED_DAY) ? (
        <Mark x={dayX(LINE_MOVED_DAY, X0, X1) - 6} y={rowB} tone="block" shape="square" />
      ) : null}
      {vet < day ? (
        <Found
          x={dayX(vet, X0, X1)}
          y={rowA + 13}
          text={`${copy.found(vet)}, ${copy.sites(staleCallSites(mode))}`}
        />
      ) : null}
      {test < day ? <Found x={dayX(test, X0, X1)} y={rowB + 13} text={copy.found(test)} /> : null}
    </g>
  );
}

function SemanticScene({ copy, share, ended }: SceneProps) {
  const day = dayAt(share * 1.1);
  const height = 270;
  const legend: readonly { text: string; tone: Tone; shape: "dot" | "square" }[] = [
    { text: copy.rename, tone: "block", shape: "square" },
    { text: copy.callers, tone: "fail", shape: "dot" },
    { text: copy.edgeTest, tone: "block", shape: "square" },
    { text: copy.lineMoved, tone: "block", shape: "square" },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <DayAxis copy={copy} y={12} upTo={day} />
      <SemanticPanel copy={copy} mode="daily" top={24} day={day} />
      <SemanticPanel copy={copy} mode="weekly" top={104} day={day} />
      {legend.map((item, index) => (
        <g key={item.text}>
          <Mark
            x={18 + (index % 2) * 170}
            y={190 + Math.floor(index / 2) * 18}
            tone={item.tone}
            shape={item.shape}
          />
          <Label
            x={28 + (index % 2) * 170}
            y={190 + Math.floor(index / 2) * 18}
            anchor="start"
            size={8.5}
            tone="on"
          >
            {item.text}
          </Label>
        </g>
      ))}
      {ended ? (
        <Summary
          y={height - 10}
          tone="fail"
          text={copy.semanticSummary(staleCallSites("daily"), staleCallSites("weekly"))}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 4 and 5: the integration build ---------- */

const STEP_W = 70;

function Pipeline({
  copy,
  y,
  build,
  litSteps,
}: {
  readonly copy: Copy;
  readonly y: number;
  readonly build: BuildRun;
  readonly litSteps: number;
}) {
  const failedAt = RECORDED.steps.indexOf(build.failedStep);
  return (
    <g>
      {RECORDED.steps.map((step, index) => {
        const x = 70 + index * (STEP_W + 14);
        const on = index < litSteps;
        let tone: Tone | undefined;
        if (on) {
          if (failedAt === -1 || index < failedAt) tone = "probe";
          else if (index === failedAt) tone = "fail";
        }
        return (
          <g key={step}>
            {index > 0 ? (
              <line x1={x - 14} y1={y + 11} x2={x} y2={y + 11} stroke={WIRE} strokeWidth={1} />
            ) : null}
            <Box x={x} y={y} w={STEP_W} h={22} tone={tone} />
            <Label x={x + STEP_W / 2} y={y + 11} size={9} mono weight={600} tone="on">
              {copy.steps[step] ?? step}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

function GateScene({ copy, share, ended }: SceneProps) {
  const builds = run("daily").merges.flatMap((merge) =>
    merge.builds.map((build, attempt) => ({ merge, build, attempt })),
  );
  const at = Math.min(builds.length - 1, Math.floor(share * builds.length));
  const current = builds[at]!;
  const { summary } = run("daily");
  const height = 196;
  const cellW = (WIDTH - 24 - (builds.length - 1) * 2) / builds.length;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} mono weight={700} tone="on">
        {copy.merging(current.merge.day, current.merge.dev)}
      </Label>
      {current.attempt > 0 ? (
        <Label x={WIDTH - 12} y={16} anchor="end" size={9} tone="probe">
          {copy.rebuilt}
        </Label>
      ) : null}
      <Label x={12} y={47} anchor="start" size={9} tone="on">
        ci.yml
      </Label>
      <Pipeline copy={copy} y={36} build={current.build} litSteps={3} />
      {!current.build.green ? (
        <Label x={WIDTH / 2} y={76} size={8.5} mono weight={700} tone="fail">
          {current.build.error.replace(/^vet: \S+ /, "")}
        </Label>
      ) : null}
      {builds.map((b, index) => {
        const x = 12 + index * (cellW + 2);
        const on = index <= at;
        return (
          <Box
            key={`${b.merge.day}-${b.merge.dev}-${b.attempt}`}
            x={x}
            y={96}
            w={cellW}
            h={18}
            tone={on ? (b.build.green ? "probe" : "fail") : undefined}
          />
        );
      })}
      {DAYS.map((d) => {
        const first = builds.findIndex((b) => b.merge.day === d);
        return (
          <Label key={d} x={12 + first * (cellW + 2)} y={124} anchor="start" size={8} tone="on">
            {copy.day(d)}
          </Label>
        );
      })}
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.gateSummary(summary.integrationBuilds, summary.redIntegrationBuilds)}
        />
      ) : null}
    </Diagram>
  );
}

function UntestedScene({ copy, share, ended }: SceneProps) {
  const withTest = mergeOf("daily", LINE_MOVED_DAY, "dan")!.builds[0]!;
  const lit = Math.min(3, Math.floor(share * 4));
  const height = 168;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="block">
        {copy.lineMoved}
      </Label>
      <Label x={12} y={47} anchor="start" size={8.5} tone="on">
        {copy.withTest}
      </Label>
      <Pipeline copy={copy} y={58} build={withTest} litSteps={lit} />
      <Label x={12} y={103} anchor="start" size={8.5} tone="on">
        {copy.withoutTest}
      </Label>
      <Pipeline copy={copy} y={114} build={RECORDED.untested} litSteps={lit} />
      {ended ? <Summary y={height - 8} tone="fail" text={copy.untestedSummary} /> : null}
    </Diagram>
  );
}
