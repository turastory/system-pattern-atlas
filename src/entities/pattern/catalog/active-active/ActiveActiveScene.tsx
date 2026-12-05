import { COPY } from "@/entities/pattern/catalog/active-active/copy";
import { RECORDED } from "@/entities/pattern/catalog/active-active/recordedRuns";
import {
  conflictRunOf,
  HOME_SCENE_MS,
  LATENCY_SCENE_MS,
  LATENCY_SPAN,
  LB_FAST,
  LB_SCENES,
  lbRunOf,
  lbStateAt,
  outcomeOf,
  ownerAt,
  SAME_KEY_STEPS,
  sameKeyStepAt,
  STEP_MS,
  WRITE_MODES,
  writeDoneAt,
  LATENCY_MODEL,
  type LbRun,
  type SceneId,
  type Side,
} from "@/entities/pattern/catalog/active-active/simulation";
import { msLabel, percent, utilTone } from "@/entities/pattern/catalog/active-active/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Meter, Node } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_600;
const LB_RUNS: Readonly<Record<number, LbRun>> = {
  60: lbRunOf(RECORDED, 60),
  120: lbRunOf(RECORDED, 120),
};
const CONFLICT = conflictRunOf(RECORDED);

type Copy = (typeof COPY)[keyof typeof COPY];
type LbScene = keyof typeof LB_SCENES;

const isLb = (scene: SceneId): scene is LbScene => scene in LB_SCENES;

const lbEnd = (scene: LbScene): number => {
  const { rate, to } = LB_SCENES[scene];
  return to ?? LB_RUNS[rate]?.endsAt ?? 0;
};

const sceneLength = (scene: SceneId): number =>
  isLb(scene)
    ? lbEnd(scene) / LB_FAST
    : scene === "same-key"
      ? SAME_KEY_STEPS.length * STEP_MS
      : scene === "home"
        ? HOME_SCENE_MS
        : LATENCY_SCENE_MS;

/** One chapter's scene: a recorded nginx or PostgreSQL run, or the latency model. */
export function ActiveActiveScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const length = sceneLength(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const ms = Math.min(time, length);
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {isLb(scene) ? (
        <LbView scene={scene} at={ms * LB_FAST} copy={copy} />
      ) : scene === "same-key" ? (
        <SameKeyView ms={ms} copy={copy} />
      ) : scene === "home" ? (
        <HomeView grow={ms / length} copy={copy} />
      ) : (
        <LatencyView at={(ms / length) * LATENCY_SPAN} copy={copy} />
      )}
      {ended ? (
        <Label
          x={342}
          y={232}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "all-failed" || outcome === "diverged" ? "fail" : "block"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Recorded nginx runs ---------- */

const LB: Point = [56, 118];
const BACKEND_Y = { b1: 76, b2: 160 } as const;
const BX = 182;
const METER = { x: 236, w: 70 } as const;

function LbView({
  scene,
  at,
  copy,
}: {
  readonly scene: LbScene;
  readonly at: number;
  readonly copy: Copy;
}) {
  const run = LB_RUNS[LB_SCENES[scene].rate]!;
  const state = lbStateAt(run, at);
  const step = state.b1Out
    ? copy.lbSteps.out
    : state.b2Down
      ? at < run.killAt + 600
        ? copy.lbSteps.killed
        : copy.lbSteps.alone
      : copy.lbSteps.both;
  const window = state.window;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.rate(run.rate)}
      </Label>
      <Label x={342} y={16} anchor="end" size={10} mono tone="on">
        {copy.p50(msLabel(window?.p50 ?? null))}
      </Label>
      <Label x={342} y={34} anchor="end" size={10} mono tone={state.errors > 0 ? "fail" : "idle"}>
        {copy.failed(state.errors)}
      </Label>
      {(["b1", "b2"] as const).map((name) => {
        const down = name === "b2" ? state.b2Down : state.b1Out;
        const served = window?.served[name] ?? 0;
        const util = state.util[name];
        return (
          <g key={name}>
            <Lane
              points={[
                [LB[0] + 34, LB[1] + (BACKEND_Y[name] - LB[1]) * 0.25],
                [BX - 30, BACKEND_Y[name]],
              ]}
              tone={down ? "fail" : served > 0 ? "on" : "idle"}
              weight={served > 0 ? 1 + served / 12 : 1.2}
              dashed={down}
            />
            <Node
              x={BX}
              y={BACKEND_Y[name]}
              w={60}
              h={30}
              radius={6}
              role="service"
              label={name}
              fontSize={11}
              {...(down ? { tone: "fail" as const } : {})}
            />
            <Meter
              x={METER.x}
              y={BACKEND_Y[name] - 2}
              w={METER.w}
              h={5}
              value={util}
              tone={utilTone(util, down)}
            />
            <Label
              x={342}
              y={BACKEND_Y[name]}
              anchor="end"
              size={10}
              mono
              tone={utilTone(util, down)}
            >
              {percent(util)}
            </Label>
            {down ? (
              <Label x={BX} y={BACKEND_Y[name] + 26} size={9} weight={600} tone="fail">
                {name === "b2" ? copy.down : copy.out}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Node
        x={LB[0]}
        y={LB[1]}
        w={68}
        h={32}
        radius={6}
        role="gate"
        label={copy.lb}
        fontSize={11}
      />
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {step}
      </Label>
    </g>
  );
}

/* ---------- Recorded same-key conflict ---------- */

const SIDE_X: Readonly<Record<Side, number>> = { a: 84, b: 268 };

function SameKeyView({ ms, copy }: { readonly ms: number; readonly copy: Copy }) {
  const step = sameKeyStepAt(ms);
  const crossing = step === "replicate";
  const share = crossing ? (ms % STEP_MS) / STEP_MS : 0;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {CONFLICT.version.split(" ")[0]}
      </Label>
      {(["a", "b"] as const).map((side) => {
        const owner = ownerAt(CONFLICT, side, step);
        const diverged = step === "settled" && owner !== side;
        return (
          <g key={side}>
            <Node
              x={SIDE_X[side]}
              y={82}
              w={80}
              h={34}
              radius={6}
              role="store"
              label={side === "a" ? copy.sideA : copy.sideB}
              fontSize={12}
            />
            <rect
              x={SIDE_X[side] - 58}
              y={128}
              width={116}
              height={26}
              rx={4}
              fill="none"
              stroke={diverged ? toneColor("fail") : GRID}
              strokeWidth={diverged ? 1.6 : 1}
            />
            <Label
              x={SIDE_X[side]}
              y={141}
              size={11}
              mono
              weight={600}
              tone={diverged ? "fail" : "on"}
            >
              {`same: owner=${owner}`}
            </Label>
          </g>
        );
      })}
      <Lane
        points={[
          [SIDE_X.a + 44, 74],
          [SIDE_X.b - 44, 74],
        ]}
        tone={step === "write" ? "idle" : "on"}
        weight={1.2}
        dashed={step === "write"}
      />
      <Lane
        points={[
          [SIDE_X.b - 44, 90],
          [SIDE_X.a + 44, 90],
        ]}
        tone={step === "write" ? "idle" : "on"}
        weight={1.2}
        dashed={step === "write"}
      />
      {crossing ? (
        <g>
          <circle
            cx={SIDE_X.a + 44 + (SIDE_X.b - SIDE_X.a - 88) * share}
            cy={74}
            r={5}
            fill={toneColor("probe")}
          />
          <circle
            cx={SIDE_X.b - 44 - (SIDE_X.b - SIDE_X.a - 88) * share}
            cy={90}
            r={5}
            fill={toneColor("probe")}
          />
        </g>
      ) : null}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {copy.sameKeySteps[step]}
      </Label>
    </g>
  );
}

/* ---------- Recorded counters: written on both sides vs on a home side ---------- */

function HomeView({ grow, copy }: { readonly grow: number; readonly copy: Copy }) {
  const expected = CONFLICT.increments * 2;
  const rows = [
    {
      key: "counter",
      label: copy.bothSides,
      a: CONFLICT.counter.a,
      b: CONFLICT.counter.b,
      expected,
    },
    ...(["a", "b"] as const).map((side) => {
      const key = CONFLICT.home.keys[side];
      return {
        key,
        label: copy.homeOn(side),
        a: CONFLICT.home.counts.a[key] ?? 0,
        b: CONFLICT.home.counts.b[key] ?? 0,
        expected: CONFLICT.increments,
      };
    }),
  ];
  const g = Math.min(1, grow);
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {CONFLICT.version.split(" ")[0]}
      </Label>
      <Label x={196} y={44} size={10} weight={600} tone="on">
        {copy.sideA}
      </Label>
      <Label x={282} y={44} size={10} weight={600} tone="on">
        {copy.sideB}
      </Label>
      {rows.map((row, index) => {
        const y = 80 + index * 50;
        const short = row.a < row.expected || row.b < row.expected;
        return (
          <g key={row.key}>
            <Label x={10} y={y - 7} anchor="start" size={11} weight={600} tone="on" mono>
              {row.key}
            </Label>
            <Label x={10} y={y + 9} anchor="start" size={9}>
              {row.label}
            </Label>
            {(["a", "b"] as const).map((side) => (
              <Label
                key={side}
                x={side === "a" ? 196 : 282}
                y={y}
                size={12}
                weight={700}
                mono
                tone={short && g >= 1 ? "fail" : "on"}
              >
                {`${Math.round(row[side] * g)} / ${row.expected}`}
              </Label>
            ))}
          </g>
        );
      })}
      <Label x={10} y={232} anchor="start" size={11} weight={600} tone="on">
        {copy.homeHeader(CONFLICT.increments)}
      </Label>
    </g>
  );
}

/* ---------- Latency model ---------- */

const T_X = 40;
const T_W = 290;

function LatencyView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const x = (ms: number) => T_X + (Math.min(ms, LATENCY_SPAN) / LATENCY_SPAN) * T_W;
  return (
    <g>
      <Label x={342} y={16} anchor="end" size={9}>
        {copy.model}
      </Label>
      {WRITE_MODES.map((mode, index) => {
        const y = 76 + index * 74;
        const done = writeDoneAt(mode);
        const finished = at >= done;
        return (
          <g key={mode}>
            <Label x={10} y={y - 24} anchor="start" size={11} weight={600} tone="on">
              {copy.modes[mode]}
            </Label>
            <line x1={T_X} x2={T_X + T_W} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
            <line x1={x(at)} x2={x(at)} y1={y - 9} y2={y + 9} stroke={FAINT} strokeWidth={0.8} />
            <rect
              x={x(0)}
              y={y - 6}
              width={Math.max(0, x(Math.min(at, LATENCY_MODEL.localMs)) - x(0))}
              height={12}
              fill={toneColor("on")}
            />
            {mode === "sync" && at > LATENCY_MODEL.localMs ? (
              <rect
                x={x(LATENCY_MODEL.localMs)}
                y={y - 6}
                width={Math.max(0, x(Math.min(at, done)) - x(LATENCY_MODEL.localMs))}
                height={12}
                fill={toneColor("probe")}
              />
            ) : null}
            {mode === "sync" ? (
              <Label x={x(LATENCY_MODEL.localMs) + 6} y={y + 18} anchor="start" size={9}>
                {copy.rtt}
              </Label>
            ) : (
              <Label x={T_X} y={y + 18} anchor="start" size={9}>
                {copy.local}
              </Label>
            )}
            {finished ? (
              <Label x={342} y={y - 24} anchor="end" size={11} weight={700} mono tone="on">
                {copy.done(done)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {[0, LATENCY_SPAN].map((tick, index) => (
        <Label key={tick} x={x(tick)} y={186} anchor={index === 0 ? "start" : "end"} size={8} mono>
          {copy.done(tick)}
        </Label>
      ))}
    </g>
  );
}
