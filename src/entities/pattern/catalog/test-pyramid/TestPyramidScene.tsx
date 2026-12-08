import { COPY } from "@/entities/pattern/catalog/test-pyramid/copy";
import {
  BUGS,
  bugResult,
  countByLevel,
  LEVELS,
  RECORDED,
  SUITES,
  type Level,
  type Pkg,
  type Suite,
} from "@/entities/pattern/catalog/test-pyramid/recordedRuns";
import {
  BUG_SCENE_SUITE,
  suiteSummary,
  type SceneId,
} from "@/entities/pattern/catalog/test-pyramid/simulation";
import {
  bugAt,
  CHANGE_AT,
  gridCells,
  revealed,
  rowTop,
  type GridLayout,
} from "@/entities/pattern/catalog/test-pyramid/stage";
import { TestCell } from "@/entities/pattern/catalog/test-pyramid/TestCell";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 8_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function TestPyramidScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "cone":
      return <ConeScene {...props} />;
    case "coneBugs":
    case "unitBugs":
    case "pyramidBugs":
      return <BugScene {...props} suite={BUG_SCENE_SUITE[scene]} />;
    case "refactor":
      return <RefactorScene {...props} />;
    case "pipeline":
      return <PipelineScene {...props} />;
  }
}

const LEVEL_OF_PKG: Record<Pkg, Level> = {
  pricing: "Unit",
  store: "Unit",
  checkout: "Service",
  httpapi: "E2E",
};

const BIG: GridLayout = { cx: 214, top: 28, cell: 13, gap: 4, rowGap: 12 };
const ROW_LEFT = 90;
const ROW_RIGHT = 340;

function RowLabels({ copy, layout }: { readonly copy: Copy; readonly layout: GridLayout }) {
  return (
    <g>
      {LEVELS.map((level) => {
        const y = rowTop(level, layout);
        return (
          <g key={level}>
            <Label x={12} y={y - 1} anchor="start" size={9} weight={700} tone="on">
              {copy.level[level]}
            </Label>
            <Label x={12} y={y + 12} anchor="start" size={7.5} mono tone="idle">
              {copy.pkgOf[level]}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/* ---------- Chapter 1: the cone suite's shape ---------- */

function ConeScene({ copy, share }: SceneProps) {
  const layout = { ...BIG, top: 36 };
  const cells = gridCells("cone", layout);
  // Reveal from the bottom row up, so the shape grows the way a suite is read.
  const order = [...cells].sort((a, b) => b.y - a.y);
  const shown = new Set(order.slice(0, revealed(cells.length, share)));
  const levels = countByLevel("cone");
  const done = shown.size === cells.length;
  const height = 142;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={10} mono weight={700} tone="on">
        cone
      </Label>
      <RowLabels copy={copy} layout={layout} />
      {cells.map((cell) =>
        shown.has(cell) ? (
          <TestCell key={cell.test.name} x={cell.x} y={cell.y} w={layout.cell} h={layout.cell} />
        ) : null,
      )}
      {done ? (
        <g>
          <Label x={WIDTH - 10} y={height - 26} anchor="end" size={9.5} mono tone="on">
            {copy.shape(cells.length, levels.Unit, levels.Service, levels.E2E)}
          </Label>
          <Label x={WIDTH - 10} y={height - 10} anchor="end" size={10} weight={700} tone="block">
            {copy.time(RECORDED.timeUs.cone.median)}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 2 to 4: four injected bugs, one suite ---------- */

function BugScene({ copy, share, ended, suite }: SceneProps & { readonly suite: Suite }) {
  const { bug, shown } = bugAt(share);
  const slice = (share * BUGS.length) % 1;
  const lit = ended || slice >= 0.35;
  const failed = new Set<string>(RECORDED.failed[bug][suite]);
  const cells = gridCells(suite, BIG);
  const pkg = RECORDED.bugPkg[bug];
  const bugRow = rowTop(LEVEL_OF_PKG[pkg], BIG);
  const result = bugResult(bug, suite);
  const summary = suiteSummary(suite);
  const levels = countByLevel(suite);
  const height = 240;
  const cols = [12, 236, 340];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={10} mono weight={700} tone="on">
        {suite}
      </Label>
      <Label x={WIDTH - 10} y={14} anchor="end" size={9.5} weight={700} tone="block">
        {copy.bug[bug]}
      </Label>
      <RowLabels copy={copy} layout={BIG} />
      <rect
        x={ROW_LEFT}
        y={bugRow - 4}
        width={ROW_RIGHT - ROW_LEFT}
        height={BIG.cell + 8}
        rx={4}
        fill="none"
        stroke={toneColor("block")}
        strokeWidth={1.2}
        strokeDasharray="4 3"
      />
      {cells.map((cell) => (
        <TestCell
          key={cell.test.name}
          x={cell.x}
          y={cell.y}
          w={BIG.cell}
          h={BIG.cell}
          tone={lit && failed.has(cell.test.name) ? "fail" : undefined}
        />
      ))}
      <Label x={12} y={110} anchor="start" size={8.5} tone="block">
        {copy.bugIn(pkg)}
      </Label>
      {lit ? (
        <Label
          x={WIDTH - 10}
          y={110}
          anchor="end"
          size={9.5}
          mono
          weight={700}
          tone={result.failed === 0 ? "block" : "fail"}
        >
          {copy.result(result.failed, result.inBugPkg)}
        </Label>
      ) : null}
      <line x1={12} y1={122} x2={WIDTH - 10} y2={122} stroke={toneColor("idle")} />
      {copy.tableHead.map((head, index) => (
        <Label
          key={head}
          x={cols[index] ?? 12}
          y={134}
          anchor={index === 0 ? "start" : "end"}
          size={8.5}
          weight={600}
          tone="on"
        >
          {head}
        </Label>
      ))}
      {BUGS.map((row, index) => {
        if (index >= shown || (index === shown - 1 && !lit)) return null;
        const r = bugResult(row, suite);
        const y = 150 + index * 15;
        const tone: Tone = r.failed === 0 ? "block" : "on";
        return (
          <g key={row}>
            <Label x={cols[0] ?? 12} y={y} anchor="start" size={9} mono tone="on">
              {`${row} (${RECORDED.bugPkg[row]})`}
            </Label>
            <Label x={cols[1] ?? 236} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
              {r.failed}
            </Label>
            <Label x={cols[2] ?? 340} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
              {r.inBugPkg}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <g>
          <Label x={12} y={height - 10} anchor="start" size={8.5} mono tone="on">
            {copy.shape(cells.length, levels.Unit, levels.Service, levels.E2E)}
          </Label>
          <Label x={WIDTH - 10} y={height - 26} anchor="end" size={9.5} weight={700} tone="fail">
            {copy.summary(summary.caught, summary.failed, summary.inBugPkg)}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: a refactor that keeps behaviour ---------- */

const MINI: Omit<GridLayout, "cx"> = { top: 44, cell: 6.5, cellH: 12, gap: 1.5, rowGap: 8 };
const COLUMN_X: Record<Suite, number> = { cone: 64, unit: 178, pyramid: 292 };

function RefactorScene({ copy, share, ended }: SceneProps) {
  const { refactor } = RECORDED;
  const broken = (suite: Suite) =>
    gridCells(suite, { ...MINI, cx: COLUMN_X[suite] }).filter((cell) =>
      (refactor.notBuilt[suite] as readonly Pkg[]).includes(cell.test.pkg),
    );
  const unitBroken = broken("unit");
  const lit = revealed(unitBroken.length, share);
  const litSet = new Set(unitBroken.slice(0, lit).map((cell) => cell.test.name));
  const done = lit === unitBroken.length;
  const height = 150;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label
        x={12}
        y={14}
        anchor="start"
        size={9.5}
        mono
        weight={700}
        tone={share >= CHANGE_AT ? "block" : "on"}
      >
        {copy.refactor(refactor.added, refactor.removed)}
      </Label>
      {SUITES.map((suite) => {
        const layout = { ...MINI, cx: COLUMN_X[suite] };
        return (
          <g key={suite}>
            <Label x={COLUMN_X[suite]} y={32} size={9.5} mono weight={700} tone="on">
              {suite}
            </Label>
            {gridCells(suite, layout).map((cell) => (
              <TestCell
                key={cell.test.name}
                x={cell.x}
                y={cell.y}
                w={MINI.cell}
                h={MINI.cellH ?? MINI.cell}
                tone={litSet.has(cell.test.name) && suite === "unit" ? "block" : undefined}
              />
            ))}
            {done ? (
              <Label
                x={COLUMN_X[suite]}
                y={116}
                size={9}
                mono
                weight={700}
                tone={refactor.notRun[suite] > 0 ? "block" : "on"}
              >
                {copy.broken(refactor.notRun[suite])}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={9.5} weight={700} tone="block">
          {copy.refactorSummary(refactor.notRun.unit, refactor.referencing.unit)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: the two stages of pyramid.yml ---------- */

function PipelineScene({ copy, share, ended }: SceneProps) {
  const { unit, e2e } = RECORDED.workflow;
  const unitShare = Math.min(1, share / 0.6);
  const unitShown = revealed(unit.passed, unitShare);
  const unitDone = unitShown === unit.passed;
  const e2eShown = share >= 0.75 ? e2e.passed : 0;
  const height = 150;
  const cell = 10;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <rect
        x={12}
        y={20}
        width={160}
        height={96}
        rx={6}
        fill={ROLE_FILL.worker}
        stroke={INK}
        strokeWidth={0.8}
      />
      <rect
        x={194}
        y={20}
        width={146}
        height={96}
        rx={6}
        fill={ROLE_FILL.worker}
        stroke={INK}
        strokeWidth={0.8}
      />
      <line
        x1={174}
        y1={68}
        x2={190}
        y2={68}
        stroke={unitDone ? INK : toneColor("idle")}
        strokeWidth={1.2}
      />
      <path d="M190 68 l-5 -3 v6 z" fill={unitDone ? INK : toneColor("idle")} />
      <Label x={20} y={34} anchor="start" size={9} weight={700} tone="on">
        {copy.stage.unit}
      </Label>
      <Label x={20} y={48} anchor="start" size={7.5} mono tone="on">
        go test -short ./...
      </Label>
      {Array.from({ length: unitShown }, (_, index) => (
        <TestCell key={index} x={20 + index * 14} y={60} w={cell} h={cell} />
      ))}
      {unitDone ? (
        <g>
          <TestCell x={20} y={80} w={cell} h={cell} dashed />
          <Label x={36} y={85} anchor="start" size={8} mono tone="idle">
            {`${unit.skipped[0] ?? ""}`}
          </Label>
          <Label x={20} y={106} anchor="start" size={8.5} mono weight={700} tone="on">
            {`${copy.passed(unit.passed)}, ${copy.skipped(unit.skipped.length)}`}
          </Label>
        </g>
      ) : null}
      <Label x={202} y={34} anchor="start" size={9} weight={700} tone="on">
        {copy.stage.e2e}
      </Label>
      <Label x={202} y={48} anchor="start" size={7.5} mono tone="on">
        go test -run E2E ./...
      </Label>
      {Array.from({ length: e2eShown }, (_, index) => (
        <TestCell key={index} x={202 + index * 14} y={60} w={cell} h={cell} />
      ))}
      {e2eShown > 0 ? (
        <Label x={202} y={106} anchor="start" size={8.5} mono weight={700} tone="on">
          {copy.passed(e2e.passed)}
        </Label>
      ) : null}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={9.5} weight={700} tone="on">
          {copy.pipelineSummary}
        </Label>
      ) : null}
    </Diagram>
  );
}
