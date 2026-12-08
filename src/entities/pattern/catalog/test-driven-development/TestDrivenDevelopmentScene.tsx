import { COPY } from "@/entities/pattern/catalog/test-driven-development/copy";
import type { StepRun } from "@/entities/pattern/catalog/test-driven-development/recordedRuns";
import {
  behavior,
  BEHAVIOR_TESTS,
  coverageOf,
  failureOf,
  HELPER_TESTS,
  helpers,
  itemState,
  KATA,
  killed,
  MUTANTS,
  phaseCounts,
  STEP,
  type ItemState,
  type SceneId,
} from "@/entities/pattern/catalog/test-driven-development/simulation";
import {
  cellWidth,
  cellX,
  litCount,
  PHASE_TONE,
} from "@/entities/pattern/catalog/test-driven-development/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_400;
const HOLD_MS = 2_200;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function TestDrivenDevelopmentScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "list":
      return <ListScene {...props} />;
    case "cycle":
      return <CycleScene {...props} />;
    case "safety":
      return <SafetyScene {...props} />;
    case "brittle":
      return <BrittleScene {...props} />;
    case "mutants":
      return <MutantsScene {...props} />;
  }
}

const STATE_TONE: Record<ItemState, Tone | undefined> = {
  pass: "probe",
  fail: "fail",
  todo: undefined,
  absent: undefined,
};

function Cell({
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
      rx={3}
      fill={state ? toneColor(tone) : tone === "on" ? INK : ROLE_FILL.worker}
      fillOpacity={state ? 0.22 : tone === "on" ? 0.14 : 1}
      stroke={state ? toneColor(tone) : INK}
      strokeWidth={state ? 1.3 : 0.8}
    />
  );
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

function StepCaption({ copy, step }: { readonly copy: Copy; readonly step: StepRun }) {
  return (
    <Label x={12} y={16} anchor="start" size={9.5} mono weight={700} tone={PHASE_TONE[step.phase]}>
      {copy.commit(step.id, copy.phase[step.phase])}
    </Label>
  );
}

/* ---------- Chapter 1: the test list empties ---------- */

function ListScene({ copy, share, ended }: SceneProps) {
  const at = Math.max(0, litCount(KATA.length, share) - 1);
  const step = KATA[at]!;
  const added = BEHAVIOR_TESTS.length - 1;
  const height = 236;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <StepCaption copy={copy} step={step} />
      {BEHAVIOR_TESTS.map((title, index) => {
        const state = itemState(step, index);
        if (state === "absent") return null;
        const y = 30 + index * 24;
        return (
          <g key={title}>
            <Cell x={12} y={y} w={232} h={19} tone={STATE_TONE[state]} />
            <Label x={20} y={y + 9.5} anchor="start" size={9} tone="on">
              {copy.tests[title] ?? title}
            </Label>
            <Label
              x={238}
              y={y + 9.5}
              anchor="end"
              size={8.5}
              mono
              weight={700}
              tone={STATE_TONE[state] ?? "idle"}
            >
              {copy.item[state]}
            </Label>
            {index === added ? (
              <Label x={252} y={y + 9.5} anchor="start" size={8.5} tone="block">
                {copy.added}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.listSummary(behavior(step).passed.length, BEHAVIOR_TESTS.length)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: red, green, refactor ---------- */

function CycleScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(KATA.length, share);
  const x0 = 12;
  const x1 = WIDTH - 12;
  const gap = 3;
  const w = cellWidth(KATA.length, x0, x1, gap);
  const maxPassed = Math.max(...KATA.map((s) => behavior(s).passed.length));
  const barTop = 64;
  const barH = 90;
  const counts = phaseCounts(KATA);
  const height = 236;
  const current = KATA[Math.max(0, lit - 1)]!;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <StepCaption copy={copy} step={current} />
      {KATA.map((s, index) => {
        const x = cellX(index, KATA.length, x0, x1, gap);
        const on = index < lit;
        const passed = behavior(s).passed.length;
        const h = (barH * passed) / maxPassed;
        return (
          <g key={s.id}>
            <Cell x={x} y={30} w={w} h={22} tone={on ? PHASE_TONE[s.phase] : undefined} />
            {on && passed > 0 ? (
              <rect
                x={x + 2}
                y={barTop + barH - h}
                width={w - 4}
                height={h}
                rx={1.5}
                fill={toneColor("probe")}
                fillOpacity={0.35}
              />
            ) : null}
            {on && (s.failed > 0 || index === lit - 1) ? (
              <Label x={x + w / 2} y={barTop + barH + 10} size={8} mono tone="on">
                {passed}
              </Label>
            ) : null}
          </g>
        );
      })}
      <line x1={x0} y1={barTop + barH} x2={x1} y2={barTop + barH} stroke={INK} strokeWidth={0.6} />
      <Label x={x0} y={barTop - 4} anchor="start" size={8.5} tone="on">
        {copy.passing}
      </Label>
      {(["red", "green", "refactor", "test"] as const).map((phase, index) => (
        <g key={phase}>
          <rect
            x={12 + index * 84}
            y={180}
            width={10}
            height={10}
            rx={2}
            fill={toneColor(PHASE_TONE[phase])}
            fillOpacity={0.35}
            stroke={toneColor(PHASE_TONE[phase])}
          />
          <Label x={26 + index * 84} y={185} anchor="start" size={9} tone="on">
            {copy.phase[phase]}
          </Label>
        </g>
      ))}
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.cycleSummary(counts.red, counts.green, counts.refactor)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 3 and 4: the later refactor ---------- */

interface Column {
  readonly label: string;
  readonly step: StepRun;
}

function stateIn(step: StepRun, title: string, helper: boolean): ItemState {
  const result = helper ? helpers(step) : behavior(step);
  if (result.failed.includes(title)) return "fail";
  if (result.passed.includes(title)) return "pass";
  return "absent";
}

function Grid({
  copy,
  columns,
  lit,
  withHelpers,
}: {
  readonly copy: Copy;
  readonly columns: readonly Column[];
  readonly lit: number;
  readonly withHelpers: boolean;
}) {
  const rows = [
    ...BEHAVIOR_TESTS.map((title) => ({ title, helper: false })),
    ...(withHelpers ? HELPER_TESTS.map((title) => ({ title, helper: true })) : []),
  ];
  const nameW = 150;
  const colW = (WIDTH - 12 - nameW - 12) / columns.length;
  const rowY = (index: number, helper: boolean) => 44 + index * 18 + (helper ? 8 : 0);
  return (
    <g>
      {columns.map((column, c) => (
        <Label
          key={column.label}
          x={nameW + 12 + colW * c + colW / 2}
          y={32}
          size={9}
          weight={700}
          tone={c < lit ? "on" : "idle"}
        >
          {column.label}
        </Label>
      ))}
      {rows.map((row, index) => {
        const y = rowY(index, row.helper);
        return (
          <g key={row.title}>
            <Label x={12} y={y + 7} anchor="start" size={8.5} tone={row.helper ? "block" : "on"}>
              {copy.tests[row.title] ?? row.title}
            </Label>
            {columns.map((column, c) => {
              const state = stateIn(column.step, row.title, row.helper);
              const on = c < lit;
              const x = nameW + 12 + colW * c + 4;
              const failure =
                state === "fail" && !row.helper
                  ? /expected (\S+) to be/.exec(failureOf(column.step, row.title))?.[1]
                  : undefined;
              return (
                <g key={column.label}>
                  {state === "absent" ? (
                    on ? (
                      <Label x={x + (colW - 8) / 2} y={y + 7} size={8} tone="idle">
                        {copy.deleted}
                      </Label>
                    ) : null
                  ) : (
                    <Cell
                      x={x}
                      y={y}
                      w={colW - 8}
                      h={14}
                      tone={on ? STATE_TONE[state] : undefined}
                    />
                  )}
                  {on && failure ? (
                    <Label x={x + (colW - 8) / 2} y={y + 7} size={8} mono weight={700} tone="fail">
                      {copy.observed(failure)}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

const sceneLit = (columns: number, share: number) =>
  Math.min(columns, Math.floor(share * columns * 1.15) + 1);

function SafetyScene({ copy, share, ended }: SceneProps) {
  const before = KATA.at(-1)!;
  const columns = [
    { label: copy.columns.before, step: before },
    { label: copy.columns.firstTry, step: STEP.firstTry },
    { label: copy.columns.fixed, step: STEP.fixed },
  ];
  const first = behavior(STEP.firstTry);
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="block">
        {copy.behavior}
      </Label>
      <Grid
        copy={copy}
        columns={columns}
        lit={sceneLit(columns.length, share)}
        withHelpers={false}
      />
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.safetySummary(first.failed.length, first.passed.length + first.failed.length)}
        />
      ) : null}
    </Diagram>
  );
}

function BrittleScene({ copy, share, ended }: SceneProps) {
  const before = KATA.at(-1)!;
  const columns = [
    { label: copy.columns.before, step: before },
    { label: copy.columns.fixed, step: STEP.fixed },
    { label: copy.columns.cleaned, step: STEP.cleaned },
  ];
  const height = 270;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="on">
        {copy.behavior}
      </Label>
      <Label x={WIDTH - 12} y={16} anchor="end" size={9.5} weight={700} tone="block">
        {copy.helpers}
      </Label>
      <Grid copy={copy} columns={columns} lit={sceneLit(columns.length, share)} withHelpers />
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.brittleSummary(helpers(STEP.fixed).failed.length)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: coverage and mutants ---------- */

function Meter({
  y,
  label,
  covered,
  total,
  grow,
}: {
  readonly y: number;
  readonly label: string;
  readonly covered: number;
  readonly total: number;
  readonly grow: number;
}) {
  const x = 70;
  const w = 200;
  return (
    <g>
      <Label x={12} y={y + 6} anchor="start" size={9} tone="on">
        {label}
      </Label>
      <rect
        x={x}
        y={y}
        width={w}
        height={12}
        rx={2}
        fill={ROLE_FILL.worker}
        stroke={INK}
        strokeWidth={0.6}
      />
      <rect
        x={x}
        y={y}
        width={(w * covered * grow) / total}
        height={12}
        rx={2}
        fill={toneColor("probe")}
        fillOpacity={0.4}
      />
      <Label x={x + w + 8} y={y + 6} anchor="start" size={9} mono weight={700} tone="probe">
        {`${covered}/${total}`}
      </Label>
    </g>
  );
}

function MutantsScene({ copy, share, ended }: SceneProps) {
  const { branches, lines } = coverageOf(STEP.final);
  const grow = Math.min(1, share / 0.25);
  const lit = share < 0.3 ? 0 : litCount(MUTANTS.length, (share - 0.3) / 0.6);
  const height = 250;
  const colW = (WIDTH - 24 - 8) / 2;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={700} tone="on">
        {copy.coverage}
      </Label>
      <Meter
        y={28}
        label={copy.branches}
        covered={branches.covered}
        total={branches.total}
        grow={grow}
      />
      <Meter y={48} label={copy.lines} covered={lines.covered} total={lines.total} grow={grow} />
      <Label x={12} y={84} anchor="start" size={9.5} weight={700} tone="on">
        {copy.mutants}
      </Label>
      {MUTANTS.map((mutant, index) => {
        const x = 12 + (index % 2) * (colW + 8);
        const y = 96 + Math.floor(index / 2) * 26;
        const on = index < lit;
        const tone: Tone = mutant.killed ? "probe" : "fail";
        return (
          <g key={mutant.id}>
            <Cell x={x} y={y} w={colW} h={20} tone={on ? tone : undefined} />
            <Label x={x + 6} y={y + 10} anchor="start" size={8.5} tone="on">
              {copy.mutantShort[mutant.id] ?? mutant.what}
            </Label>
            {on ? (
              <Label
                x={x + colW - 6}
                y={y + 10}
                anchor="end"
                size={8}
                mono
                weight={700}
                tone={tone}
              >
                {mutant.killed ? copy.killed : copy.survived}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Summary y={height - 12} tone="fail" text={copy.mutantSummary(killed(), MUTANTS.length)} />
      ) : null}
    </Diagram>
  );
}
