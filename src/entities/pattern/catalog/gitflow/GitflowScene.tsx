import { COPY } from "@/entities/pattern/catalog/gitflow/copy";
import {
  conflictsOf,
  gitflowGraph,
  RELEASE_COMMANDS,
  result,
  TAGS,
  trunkGraph,
  won,
  type GraphStep,
  type Lane,
  type Run,
  type SceneId,
} from "@/entities/pattern/catalog/gitflow/simulation";
import { layout, shownAt, type Placed } from "@/entities/pattern/catalog/gitflow/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_400;
const HOLD_MS = 2_400;
const X0 = 96;
const X1 = WIDTH - 22;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function GitflowScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  const all = () => true;
  switch (scene) {
    case "model":
      return (
        <GraphScene
          {...props}
          run="gitflow"
          keep={(s) => !touches(s, "release") && !touches(s, "hotfix")}
          summary={copy.modelSummary(FEATURE_MERGES)}
          tone="probe"
        />
      );
    case "release":
      return (
        <GraphScene
          {...props}
          run="gitflow"
          keep={(_step, index) => index <= FIRST_RELEASE_END}
          summary={copy.releaseSummary(RELEASE_COMMANDS)}
          tone="probe"
        />
      );
    case "hotfix":
      return (
        <GraphScene {...props} run="gitflow" keep={all} summary={copy.hotfixSummary} tone="probe" />
      );
    case "forgot":
      return (
        <GraphScene
          {...props}
          run="gitflow-forgot"
          keep={all}
          summary={copy.forgotSummary}
          tone="fail"
        />
      );
    case "trunk":
      return (
        <GraphScene
          {...props}
          run="trunk"
          keep={all}
          summary={copy.trunkSummary(
            result("gitflow").commands.total,
            result("gitflow-forgot").commands.total,
            result("trunk").commands.total,
          )}
          tone="probe"
        />
      );
  }
}

/** Merges of a feature into develop, and the last step of release 1.0.0, in the git-flow graph. */
const FEATURE_MERGES = gitflowGraph("gitflow").filter((s) => s.from === "feature").length;
const FIRST_RELEASE_END = gitflowGraph("gitflow").findIndex(
  (s) => s.lane === "develop" && s.from === "release",
);

const touches = (step: GraphStep, lane: Lane) => step.lane === lane || step.from === lane;

const GITFLOW_LANES: readonly Lane[] = ["main", "hotfix", "release", "develop", "feature"];
const TRUNK_LANES: readonly Lane[] = ["short", "main", "release"];

function GraphScene({
  copy,
  share,
  ended,
  run,
  keep,
  summary,
  tone,
}: {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
  readonly run: Run;
  readonly keep: (step: GraphStep, index: number) => boolean;
  readonly summary: string;
  readonly tone: Tone;
}) {
  const isTrunk = run === "trunk";
  const lanes = isTrunk ? TRUNK_LANES : GITFLOW_LANES;
  const laneY = (lane: Lane) => 34 + lanes.indexOf(lane) * 26;
  const steps = isTrunk
    ? trunkGraph()
    : gitflowGraph(run === "gitflow" ? "gitflow" : "gitflow-forgot");
  const placed = layout(steps, laneY, X0, X1).filter((p) => keep(p.step, p.index));
  const shown = ended ? placed.length : shownAt(share, placed.length);
  const visible = placed.slice(0, shown);
  const bottom = laneY(lanes.at(-1)!) + 20;
  const tagsY = bottom + 16;
  const height = tagsY + 62;
  const res = result(run);
  const conflicts = conflictsOf(run);
  const tagsShown = TAGS.filter((tag) => visible.some((p) => p.step.tag === tag));
  const usedLanes = new Set(placed.flatMap((p) => [p.step.lane, p.step.from]).filter(Boolean));
  const firstX = (lane: Lane) => visible.find((p) => p.step.lane === lane)?.at.x;
  const lastX = (lane: Lane) => visible.findLast((p) => p.step.lane === lane)?.at.x;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {lanes
        .filter((lane) => usedLanes.has(lane))
        .map((lane) => {
          const y = laneY(lane);
          const long = lane === "main" || lane === "develop";
          const a = firstX(lane);
          const b = lastX(lane);
          return (
            <g key={lane}>
              <Label x={12} y={y} anchor="start" size={9} mono weight={long ? 700 : 500} tone="on">
                {lane === "release" && isTrunk ? copy.trunkRelease : copy.lanes[lane]}
              </Label>
              <line
                x1={X0 - 8}
                y1={y}
                x2={X1 + 8}
                y2={y}
                stroke={WIRE}
                strokeWidth={0.4}
                strokeDasharray="2 3"
              />
              {long && a !== undefined && b !== undefined ? (
                <line x1={a} y1={y} x2={b} y2={y} stroke={INK} strokeWidth={1.6} />
              ) : null}
            </g>
          );
        })}
      {visible.map((p) => (
        <Step
          key={p.index}
          placed={p}
          copy={copy}
          lines={conflictLines(p, conflicts)}
          bottom={bottom}
        />
      ))}
      {!isTrunk && run === "gitflow-forgot"
        ? visible
            .filter((p) => p.step.lane === "release" && p.step.label === "1.1.0")
            .map(() => (
              <Label
                key="guard"
                x={12}
                y={tagsY + 40}
                anchor="start"
                size={8}
                weight={700}
                tone="fail"
              >
                {copy.guardFail}
              </Label>
            ))
        : null}
      {tagsShown.map((tag, i) => {
        const state = res.tags[tag];
        const paid = state.probe.shipping > 0;
        const x = X0 + ((X1 - X0) * (i + 0.5)) / 3;
        return (
          <g key={tag}>
            <Label x={x} y={tagsY} size={9} mono weight={700} tone="on">
              {tag}
            </Label>
            <Label x={x} y={tagsY + 13} size={8.5} tone={paid ? "fail" : "probe"}>
              {copy.shipping(won(state.probe.shipping))}
            </Label>
            {!state.test.ok ? (
              <Label x={x} y={tagsY + 25} size={8} tone="fail">
                {copy.testFail}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 6} anchor="end" size={10.5} weight={700} tone={tone}>
          {summary}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Lines in conflict at this step, or 0: matched by the lane merged into. */
function conflictLines(placed: Placed, conflicts: ReturnType<typeof conflictsOf>): number {
  if (!placed.step.conflict) return 0;
  const into = placed.step.lane === "release" ? "release-1.0.0" : placed.step.lane;
  return conflicts.find((c) => c.into === into)?.lines ?? 0;
}

function Step({
  placed,
  copy,
  lines,
  bottom,
}: {
  readonly placed: Placed;
  readonly copy: Copy;
  readonly lines: number;
  readonly bottom: number;
}) {
  const { step, at, from } = placed;
  const tone: Tone = step.conflict
    ? "fail"
    : step.lane === "hotfix" || step.from === "hotfix"
      ? "block"
      : "probe";
  return (
    <g>
      {from ? (
        <line
          x1={from.x}
          y1={from.y}
          x2={at.x}
          y2={at.y}
          stroke={toneColor(tone)}
          strokeWidth={step.conflict ? 1.8 : 1.1}
        />
      ) : null}
      <circle
        cx={at.x}
        cy={at.y}
        r={step.kind === "merge" ? 3.2 : 3.8}
        fill={step.kind === "merge" ? toneColor(step.conflict ? "fail" : "on") : toneColor(tone)}
        fillOpacity={step.kind === "merge" ? 1 : 0.35}
        stroke={toneColor(step.kind === "merge" ? (step.conflict ? "fail" : "on") : tone)}
      />
      {step.tag ? (
        <circle cx={at.x} cy={at.y} r={6.5} fill="none" stroke={INK} strokeWidth={1} />
      ) : null}
      {lines > 0 ? (
        <Label x={at.x} y={bottom} anchor="end" size={8} weight={700} tone="fail">
          {copy.conflict(lines)}
        </Label>
      ) : null}
    </g>
  );
}
