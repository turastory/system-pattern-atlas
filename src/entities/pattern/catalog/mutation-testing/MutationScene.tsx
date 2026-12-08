import { COPY } from "@/entities/pattern/catalog/mutation-testing/copy";
import { RECORDED, type Suite } from "@/entities/pattern/catalog/mutation-testing/recordedRuns";
import { rowsOf, type SceneId } from "@/entities/pattern/catalog/mutation-testing/simulation";
import {
  cellX,
  litCount,
  mutantTone,
  shortCode,
} from "@/entities/pattern/catalog/mutation-testing/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;
const ROW_TOP = 34;
const ROW_H = 19;
const CODE_X = 30;
const CELLS_X = 228;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function MutationScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "coverage":
      return <CoverageScene {...props} />;
    case "weak":
      return <RunScene {...props} suite="weak" />;
    case "strong":
      return <RunScene {...props} suite="strong" />;
    case "equivalent":
      return <EquivalentScene {...props} />;
    case "cost":
      return <CostScene {...props} />;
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

/** The code column every run scene shares: line number and the line's code. */
function CodeRows({ suite, header }: { readonly suite: Suite; readonly header: string }) {
  const copy = COPY[useLocale()];
  return (
    <g>
      <Label x={8} y={16} anchor="start" size={9} mono weight={700} tone="on">
        {copy.file}
      </Label>
      <Label x={CELLS_X} y={16} anchor="start" size={9} weight={600} tone="on">
        {header}
      </Label>
      {rowsOf(suite).map((row, index) => {
        const y = ROW_TOP + index * ROW_H;
        return (
          <g key={row.line}>
            <Label x={22} y={y} anchor="end" size={8} mono>
              {row.line}
            </Label>
            <Label x={CODE_X} y={y} anchor="start" size={8} mono tone="on">
              {shortCode(row.code)}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

function rowsHeight(suite: Suite): number {
  return ROW_TOP + rowsOf(suite).length * ROW_H;
}

/* ---------- Chapter 1: every line runs ---------- */

function CoverageScene({ copy, share, ended }: SceneProps) {
  const rows = rowsOf("weak");
  const lit = litCount(rows.length, share);
  const height = rowsHeight("weak") + 26;
  const { lines, branches } = RECORDED.coverage.weak;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <CodeRows suite="weak" header={copy.covered} />
      {rows.map((row, index) => (
        <rect
          key={row.line}
          x={CELLS_X}
          y={ROW_TOP + index * ROW_H - 5}
          width={index < lit ? 110 : 0}
          height={10}
          rx={2}
          fill={toneColor("probe")}
          fillOpacity={0.35}
        />
      ))}
      {ended ? (
        <Summary y={height - 12} tone="probe" text={copy.coverageSummary(lines, branches)} />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 2 and 3: each mutant killed or survived ---------- */

function RunScene({
  copy,
  share,
  ended,
  suite,
}: SceneProps & { readonly suite: "weak" | "strong" }) {
  const rows = rowsOf(suite);
  const total = rows.reduce((sum, row) => sum + row.mutants.length, 0);
  const lit = litCount(total, share);
  const height = rowsHeight(suite) + 40;
  const run = RECORDED.stryker[suite];
  let order = 0;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <CodeRows suite={suite} header={copy.mutants} />
      {rows.map((row, index) => {
        const y = ROW_TOP + index * ROW_H - 5;
        return (
          <g key={row.line}>
            {row.mutants.map((mutant, slot) => {
              const shown = order++ < lit;
              const tone = shown ? mutantTone(mutant.status) : undefined;
              return (
                <rect
                  key={slot}
                  x={cellX(CELLS_X, slot, row.mutants.length, WIDTH - 6)}
                  y={y}
                  width={9}
                  height={10}
                  rx={2}
                  fill={tone === "fail" ? toneColor("fail") : tone === "on" ? FAINT : PAPER}
                  stroke={tone ? "none" : GRID}
                />
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <>
          <Summary
            y={height - 28}
            tone={run.survived > 1 ? "fail" : "on"}
            text={copy.runSummary(run.killed, run.survived, run.score)}
          />
          <Summary
            y={height - 11}
            tone={run.exit === 0 ? "probe" : "fail"}
            text={copy.breakLine(RECORDED.thresholdBreak, run.exit)}
          />
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: the equivalent mutant ---------- */

const QTY_CASES = [
  { qty: -1, price: 500 },
  { qty: 0, price: 500 },
  { qty: 2, price: 1_000 },
] as const;

function EquivalentScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(QTY_CASES.length, share);
  const height = 196;
  const colOriginal = 150;
  const colMutant = 262;
  const outcome = (qty: number, price: number, skipBelowOrAt: boolean) => {
    const skipped = skipBelowOrAt ? qty <= 0 : qty < 0;
    if (skipped) return copy.skip;
    return qty === 0 ? copy.addZero : copy.add((price * qty).toLocaleString("en-US"));
  };
  const { ignored } = RECORDED;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={colOriginal} y={14} size={9} weight={700} tone="on">
        {copy.original}
      </Label>
      <Label x={colMutant} y={14} size={9} weight={700} tone="fail">
        {copy.mutant}
      </Label>
      <Label x={colOriginal} y={30} size={8.5} mono tone="on">
        if (line.qty &lt;= 0)
      </Label>
      <Label x={colMutant} y={30} size={8.5} mono tone="fail">
        if (line.qty &lt; 0)
      </Label>
      <line x1={10} y1={42} x2={WIDTH - 10} y2={42} stroke={GRID} />
      {QTY_CASES.map((c, index) => {
        const y = 60 + index * 24;
        const shown = index < lit;
        const original = outcome(c.qty, c.price, true);
        const mutant = outcome(c.qty, c.price, false);
        const sameSum = (c.qty <= 0 ? 0 : c.qty * c.price) === (c.qty < 0 ? 0 : c.qty * c.price);
        return (
          <g key={c.qty} opacity={shown ? 1 : 0.25}>
            <Label x={14} y={y} anchor="start" size={9} mono tone="on">
              {`${copy.qty} ${c.qty}`}
            </Label>
            <Label x={colOriginal} y={y} size={9}>
              {original}
            </Label>
            <Label x={colMutant} y={y} size={9} tone={mutant === original ? "idle" : "block"}>
              {mutant}
            </Label>
            {shown ? (
              <Label
                x={WIDTH - 10}
                y={y}
                anchor="end"
                size={8.5}
                weight={700}
                tone={sameSum ? "probe" : "fail"}
              >
                {sameSum ? "=" : "!="}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={14} y={140} anchor="start" size={9} tone="probe" weight={600}>
        {lit >= QTY_CASES.length ? copy.same : ""}
      </Label>
      {ended ? (
        <Summary
          y={height - 14}
          tone="probe"
          text={copy.ignoredSummary(ignored.killed, ignored.ignored, ignored.score)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: what a run costs ---------- */

function CostScene({ copy, share, ended }: SceneProps) {
  const { vitestMs, stryker, incremental } = RECORDED;
  const rows = [
    { label: copy.costRows.vitest, ms: vitestMs.strong, tone: "probe" as Tone },
    { label: copy.costRows.stryker, ms: stryker.strong.ms, tone: "block" as Tone },
    { label: copy.costRows.incremental, ms: incremental.ms, tone: "probe" as Tone },
  ];
  const max = Math.max(...rows.map((row) => row.ms));
  const grow = Math.min(1, Math.max(0, (share - 0.1) / 0.6));
  const barX = 112;
  const barMax = 180;
  const height = 150;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, index) => {
        const y = 22 + index * 30;
        const w = Math.max(2, (barMax * row.ms * grow) / max);
        return (
          <g key={row.label}>
            <Label x={10} y={y + 6} anchor="start" size={9} weight={600} tone="on">
              {row.label}
            </Label>
            <rect
              x={barX}
              y={y}
              width={w}
              height={12}
              rx={2}
              fill={toneColor(row.tone)}
              fillOpacity={0.4}
              stroke={toneColor(row.tone)}
              strokeWidth={0.8}
            />
            {grow >= 1 ? (
              <Label
                x={barX + w + 6}
                y={y + 6}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={row.tone}
              >
                {copy.seconds(row.ms)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="on"
          text={copy.costSummary(
            stryker.strong.mutants,
            stryker.strong.testsPerMutant,
            incremental.reused,
          )}
        />
      ) : null}
    </Diagram>
  );
}
