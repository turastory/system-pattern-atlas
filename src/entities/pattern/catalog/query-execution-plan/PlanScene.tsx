import { COPY } from "@/entities/pattern/catalog/query-execution-plan/copy";
import {
  num,
  planNodes,
  planValue,
  RUN,
  SCANS,
  SCENE_TIMING,
  SELECTIVITY,
  STALE,
  type SceneId,
} from "@/entities/pattern/catalog/query-execution-plan/simulation";
import {
  count,
  logBar,
  msLabel,
  planColor,
} from "@/entities/pattern/catalog/query-execution-plan/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_X = 8;
const BAR_W = 220;

type Copy = (typeof COPY)["ko" | "en"];

/** A plan node box: node type on the left, a value on the right. */
function NodeBox({
  x,
  y,
  label,
  value,
  isShown,
}: {
  x: number;
  y: number;
  label: string;
  value: string;
  isShown: boolean;
}) {
  return (
    <g opacity={isShown ? 1 : 0.18}>
      <rect x={x} y={y} width={X1 - x} height={24} rx={5} fill={PAPER} stroke={INK} />
      <Label x={x + 8} y={y + 12} anchor="start" size={10} mono weight={650} tone="on">
        {label}
      </Label>
      <Label x={X1 - 8} y={y + 12} anchor="end" size={9.5} mono>
        {value}
      </Label>
    </g>
  );
}

const EXPLAIN_NODES = planNodes(RUN.explain);

/** Chapter 1: EXPLAIN prints the tree with estimates; the child appears first, then its parent. */
function ExplainScene({ copy, progress }: { copy: Copy; progress: number }) {
  const [gather, scan] = EXPLAIN_NODES;
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.explain}
      </Label>
      <line x1={22} x2={22} y1={58} y2={84} stroke={WIRE} />
      <line x1={22} x2={36} y1={84} y2={84} stroke={WIRE} />
      <NodeBox
        x={X0}
        y={34}
        label={gather!.nodeType}
        value={`rows=${gather!.estimatedRows} (${copy.estimated})`}
        isShown={progress >= 0.45}
      />
      <NodeBox
        x={36}
        y={72}
        label={`${scan!.nodeType} on ${scan!.on}`}
        value={`rows=${scan!.estimatedRows}`}
        isShown={progress >= 0.1}
      />
      <Label x={44} y={108} anchor="start" size={9} mono>
        {planValue(RUN.explain, /(Filter: \([^)]*\))/)}
      </Label>
      {progress >= 1 ? (
        <Label x={X0} y={134} anchor="start" size={10} mono weight={650} tone="probe">
          {copy.notExecuted(msLabel(num(RUN.explain, "explain_ms")))}
        </Label>
      ) : null}
    </Diagram>
  );
}

const ANALYZE_NODES = planNodes(RUN.analyze);
const LOOPS = ANALYZE_NODES[1]!.loops;
const REMOVED_PER_LOOP = Number(planValue(RUN.analyze, /Rows Removed by Filter: (\d+)/));
const ROWS_PER_LOOP = planValue(RUN.analyze, /Seq Scan on orders .*?actual time=\S+ rows=(\d+)/);

/** Chapter 2: the same tree after it ran, with what the scan read and threw away. */
function AnalyzeScene({ copy, progress }: { copy: Copy; progress: number }) {
  const [gather, scan] = ANALYZE_NODES;
  const read = progress * (REMOVED_PER_LOOP * LOOPS);
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.analyze}
      </Label>
      <line x1={22} x2={22} y1={58} y2={84} stroke={WIRE} />
      <line x1={22} x2={36} y1={84} y2={84} stroke={WIRE} />
      <NodeBox
        x={X0}
        y={34}
        label={gather!.nodeType}
        value={progress >= 1 ? `rows=${gather!.actualRows} loops=1` : ""}
        isShown={progress >= 0.85}
      />
      <NodeBox
        x={36}
        y={72}
        label={`${scan!.nodeType} on ${scan!.on}`}
        value={`rows=${ROWS_PER_LOOP} loops=${LOOPS}`}
        isShown
      />
      <rect x={36} y={106} width={X1 - 36} height={9} fill="none" stroke={WIRE} />
      <rect
        x={36}
        y={106}
        width={Math.max(0.8, (read / (REMOVED_PER_LOOP * LOOPS)) * (X1 - 36))}
        height={9}
        fill={progress >= 1 ? planColor(true) : FAINT}
      />
      <Label x={36} y={126} anchor="start" size={9.5} mono tone="block">
        {copy.removed(count(REMOVED_PER_LOOP), LOOPS)}
      </Label>
      {progress >= 1 ? (
        <g>
          <Label x={X1} y={126} anchor="end" size={9.5} mono tone="probe">
            {copy.returned(String(gather!.actualRows))}
          </Label>
          <Label x={X0} y={158} anchor="start" size={10} mono weight={650} tone="on">
            {copy.totals(msLabel(num(RUN.analyze, "exec_ms")), count(gather!.buffers ?? 0))}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const BUFFER_MAX = 20_000;

/** Chapter 3: Seq Scan, Bitmap Heap Scan and Index Only Scan for the same customer. */
function ScansScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={160} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.scans}
      </Label>
      {SCANS.map((scan, index) => {
        const y = 36 + index * 40;
        const isShown = progress >= index * 0.3;
        const isSeq = index === 0;
        return (
          <g key={scan.run} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y} anchor="start" size={10} mono weight={650} tone="on">
              {scan.node.nodeType}
            </Label>
            {isShown ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={10}
                mono
                weight={700}
                tone={isSeq ? "block" : "probe"}
              >
                {copy.buffersMs(count(scan.buffers), msLabel(scan.execMs))}
              </Label>
            ) : null}
            <rect x={BAR_X} y={y + 9} width={X1 - BAR_X} height={10} fill="none" stroke={WIRE} />
            <rect
              x={BAR_X}
              y={y + 9}
              width={logBar(isShown ? scan.buffers : 1, BUFFER_MAX, X1 - BAR_X)}
              height={10}
              fill={isShown ? planColor(isSeq) : FAINT}
            />
          </g>
        );
      })}
    </Diagram>
  );
}

const ROW_MAX = 1_000_000;

/** Chapter 4: the same query shape for three values; the estimate decides the scan. */
function SelectivityScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={160} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.selectivity}
      </Label>
      {SELECTIVITY.map((item, index) => {
        const y = 36 + index * 40;
        const isShown = progress >= 0.15 + index * 0.25;
        const isIndex = item.node.nodeType !== "Seq Scan";
        const status = item.run.replace("qp/sel-", "");
        return (
          <g key={item.run} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y} anchor="start" size={10} mono weight={650} tone="on">
              {`'${status}' ${copy.share[index]}`}
            </Label>
            <Label
              x={X1}
              y={y}
              anchor="end"
              size={10}
              mono
              weight={700}
              tone={isIndex ? "probe" : "on"}
            >
              {isShown ? `${item.node.nodeType}, ${msLabel(item.execMs)}ms` : ""}
            </Label>
            <rect
              x={BAR_X}
              y={y + 9}
              width={logBar(isShown ? (item.node.actualRows ?? 1) : 1, ROW_MAX, BAR_W + 60)}
              height={10}
              fill={isShown ? (isIndex ? planColor(false) : INK) : FAINT}
            />
            <rect
              x={BAR_X}
              y={y + 9}
              width={logBar(item.node.estimatedRows, ROW_MAX, BAR_W + 60)}
              height={10}
              fill="none"
              stroke={INK}
              strokeDasharray="3 2"
            />
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 5: the join planned from stale statistics, then after ANALYZE. */
function StatsScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={196} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.stats}
      </Label>
      {STALE.map((plan, index) => {
        const y = 36 + index * 80;
        const [top] = plan.nodes;
        const inner = plan.nodes.find((node) => node.loops > 1);
        const local = Math.min(1, Math.max(0, (progress - index * 0.5) / 0.45));
        const isShown = progress >= index * 0.5;
        const isDone = local >= 1;
        const actual = isShown ? Math.min(top!.actualRows ?? 1, 10 ** (local * 5)) : 1;
        const isBad = index === 0;
        return (
          <g key={plan.run} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y} anchor="start" size={10} weight={650}>
              {copy.stale[index]}
            </Label>
            <Label x={X0} y={y + 18} anchor="start" size={10} mono weight={650} tone="on">
              {top!.nodeType}
            </Label>
            <Label x={X1} y={y + 18} anchor="end" size={9.5} mono>
              {copy.rows(count(top!.estimatedRows), count(top!.actualRows ?? 0))}
            </Label>
            <rect
              x={BAR_X}
              y={y + 28}
              width={logBar(actual, 1e6, X1 - BAR_X)}
              height={9}
              fill={isDone ? planColor(isBad) : FAINT}
            />
            <rect
              x={BAR_X}
              y={y + 28}
              width={logBar(top!.estimatedRows, 1e6, X1 - BAR_X)}
              height={9}
              fill="none"
              stroke={INK}
              strokeDasharray="3 2"
            />
            {inner ? (
              <Label x={X0} y={y + 50} anchor="start" size={9.5} mono tone="block">
                {copy.inner(count(inner.loops))}
              </Label>
            ) : null}
            {isDone ? (
              <Label
                x={X1}
                y={y + 50}
                anchor="end"
                size={10}
                mono
                weight={700}
                tone={isBad ? "block" : "probe"}
              >
                {copy.buffersMs(count(top!.buffers ?? 0), msLabel(plan.execMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function PlanScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "explain") return <ExplainScene copy={copy} progress={progress} />;
  if (scene === "analyze") return <AnalyzeScene copy={copy} progress={progress} />;
  if (scene === "scans") return <ScansScene copy={copy} progress={progress} />;
  if (scene === "selectivity") return <SelectivityScene copy={copy} progress={progress} />;
  return <StatsScene copy={copy} progress={progress} />;
}
