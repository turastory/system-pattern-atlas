import { COPY } from "@/entities/pattern/catalog/table-partitioning/copy";
import {
  DELETE_FLAT,
  DROP_PARTITION,
  GENERIC,
  MONTH,
  NOKEY,
  PLAN_TIME_PARTITIONS,
  ROWS_PER_PARTITION,
  RUNTIME,
  SCENE_TIMING,
  type QueryPair,
  type SceneId,
} from "@/entities/pattern/catalog/table-partitioning/simulation";
import {
  count,
  DEAD_COLOR,
  MARCH,
  mb,
  msLabel,
  READ_COLOR,
} from "@/entities/pattern/catalog/table-partitioning/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, type Tone, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** 0 before `from`, 1 after `to`, linear between. */
const phase = (progress: number, from: number, to: number) =>
  clamp((progress - from) / (to - from));

const ROW_MAX = 260_000;
const COL_W = 18;
const COL_STEP = 26;
const COLS_X = 22;

/** Twelve monthly partition columns; `fill(i)` picks each column's colour, `drop` fades January out. */
function MonthColumns({
  copy,
  base,
  height,
  fill,
  drop = 0,
}: {
  copy: Copy;
  base: number;
  height: number;
  fill: (index: number) => string;
  drop?: number;
}) {
  return (
    <g>
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {ROWS_PER_PARTITION.map((rows, index) => {
        const h = (rows / ROW_MAX) * height;
        const x = COLS_X + index * COL_STEP;
        const isGone = index === 0 && drop > 0;
        return (
          <g key={index} opacity={isGone ? 1 - drop : 1}>
            <rect x={x} y={base - h} width={COL_W} height={h} fill={fill(index)} />
            <Label x={x + COL_W / 2} y={base + 11} size={8.5} mono tone="on">
              {copy.months[index]!}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/** Two result rows: the flat table against the partitioned one. */
function CompareRows({
  copy,
  y,
  pair,
  partitionLabel,
  shown,
}: {
  copy: Copy;
  y: number;
  pair: QueryPair;
  partitionLabel: string;
  shown: number;
}) {
  const rows = [
    { label: copy.rowFlat, buffers: pair.flat.buffers, ms: pair.flat.medianMs, tone: "on" },
    {
      label: partitionLabel,
      buffers: pair.partitioned.buffers,
      ms: pair.partitioned.medianMs,
      tone: "probe",
    },
  ] as const;
  return (
    <g>
      {rows.map((item, index) => (
        <g key={item.label} opacity={index < shown ? 1 : 0.25}>
          <Label x={X0} y={y + index * 18} anchor="start" size={9.5} mono tone="on">
            {item.label}
          </Label>
          {index < shown ? (
            <Label
              x={X1}
              y={y + index * 18}
              anchor="end"
              size={9.5}
              mono
              weight={700}
              tone={item.tone}
            >
              {copy.buffersMs(count(item.buffers), msLabel(item.ms))}
            </Label>
          ) : null}
        </g>
      ))}
    </g>
  );
}

/** Chapter 1: DELETE leaves dead tuples; VACUUM clears them but the table keeps its size. */
function DeleteScene({ copy, progress }: { copy: Copy; progress: number }) {
  const del = phase(progress, 0.1, 0.4);
  const vac = phase(progress, 0.65, 0.85);
  const top = 30;
  const height = 120;
  const jan = (ROWS_PER_PARTITION[0]! / ROWS_PER_PARTITION.reduce((a, b) => a + b)) * height;
  const lines: { text: string; tone: Tone; at: number }[] = [
    {
      text: copy.deleteLine(DELETE_FLAT.ms, mb(DELETE_FLAT.walBytes)),
      tone: "block",
      at: 0.4,
    },
    { text: copy.deadLine(count(DELETE_FLAT.deadTuples)), tone: "block", at: 0.5 },
    {
      text: copy.vacuumLine(DELETE_FLAT.vacuumMs, mb(DELETE_FLAT.vacuumWalBytes)),
      tone: "on",
      at: 0.85,
    },
    { text: copy.sizeLine(mb(DELETE_FLAT.bytesAfterVacuum)), tone: "block", at: 0.95 },
  ];
  return (
    <Diagram width={WIDTH} height={170} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.delete}
      </Label>
      <rect x={40} y={top} width={60} height={height} fill={FAINT} />
      <rect
        x={40}
        y={top + height - jan}
        width={60}
        height={jan}
        fill={vac > 0 ? GRID : DEAD_COLOR}
        opacity={vac > 0 ? 1 : del}
      />
      <rect x={40} y={top} width={60} height={height} fill="none" stroke={INK} strokeWidth={0.8} />
      <Label x={70} y={top + height + 13} size={9} mono tone="on">
        {copy.flatTable}
      </Label>
      <Label x={108} y={top + height - jan / 2 + 3} anchor="start" size={8.5} mono>
        {copy.janRows(count(DELETE_FLAT.rows))}
      </Label>
      {lines.map((line, index) =>
        progress >= line.at ? (
          <Label
            key={index}
            x={X1}
            y={40 + index * 22}
            anchor="end"
            size={9.5}
            mono
            weight={700}
            tone={line.tone}
          >
            {line.text}
          </Label>
        ) : null,
      )}
    </Diagram>
  );
}

/** Chapter 2: January leaves as one partition; the other eleven stay untouched. */
function DropScene({ copy, progress }: { copy: Copy; progress: number }) {
  const drop = phase(progress, 0.25, 0.6);
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.drop}
      </Label>
      <MonthColumns
        copy={copy}
        base={100}
        height={64}
        drop={drop}
        fill={(index) => (index === 0 && drop > 0 ? DEAD_COLOR : FAINT)}
      />
      {progress >= 0.6 ? (
        <>
          <Label x={X0} y={130} anchor="start" size={9.5} mono weight={700} tone="probe">
            {copy.detachLine(DROP_PARTITION.detachMs, DROP_PARTITION.dropMs)}
          </Label>
          <Label x={X1} y={130} anchor="end" size={9.5} mono weight={700} tone="probe">
            {copy.walLine(mb(DROP_PARTITION.walBytes))}
          </Label>
        </>
      ) : null}
      {progress >= 0.75 ? (
        <Label x={X0} y={152} anchor="start" size={9.5} mono weight={700} tone="probe">
          {copy.freedLine(mb(DROP_PARTITION.bytesFreed), DROP_PARTITION.deadTuples)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 3: a range on the key reads March only; the flat table's index reads less still. */
function PruneScene({ copy, progress }: { copy: Copy; progress: number }) {
  const lit = progress >= 0.25;
  const x = COLS_X + MARCH * COL_STEP;
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.prune}
      </Label>
      <MonthColumns
        copy={copy}
        base={88}
        height={48}
        fill={(index) => (lit && index === MARCH ? READ_COLOR : FAINT)}
      />
      {lit ? (
        <Label x={x + COL_W / 2} y={30} size={9} mono weight={700} tone="probe">
          {copy.query}
        </Label>
      ) : null}
      <CompareRows
        copy={copy}
        y={118}
        pair={MONTH}
        partitionLabel={copy.rowPartition(MONTH.partitioned.scanned)}
        shown={progress >= 0.85 ? 2 : progress >= 0.55 ? 1 : 0}
      />
    </Diagram>
  );
}

const SQUARE = 10;
const SQ_X = 150;
const SQ_STEP = 13;

/** Chapter 4: pruning at plan time, at executor start (generic plan) and during execution. */
function RuntimeScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    { key: "literal", keep: MARCH, removed: 11, at: 0.2 },
    { key: "generic", keep: MARCH, removed: GENERIC.subplansRemoved, at: 0.45 },
    { key: "subquery", keep: 11, removed: RUNTIME.neverExecuted, at: 0.7 },
  ] as const;
  const result = {
    literal: copy.planResults.literal(PLAN_TIME_PARTITIONS),
    generic: copy.planResults.generic(GENERIC.subplansRemoved),
    subquery: copy.planResults.subquery(RUNTIME.neverExecuted),
  };
  return (
    <Diagram width={WIDTH} height={124} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.runtime}
      </Label>
      {rows.map((item, index) => {
        const y = 28 + index * 32;
        const isDone = progress >= item.at;
        return (
          <g key={item.key}>
            <Label x={X0} y={y + 8} anchor="start" size={9.5} mono tone="on">
              {copy.planRows[item.key]}
            </Label>
            {Array.from({ length: 12 }, (_, month) => {
              const isKept = month === item.keep;
              const isLiteralGone = item.key === "literal" && !isKept;
              return (
                <rect
                  key={month}
                  x={SQ_X + month * SQ_STEP}
                  y={y}
                  width={SQUARE}
                  height={SQUARE}
                  fill={isDone ? (isKept ? READ_COLOR : isLiteralGone ? "none" : GRID) : FAINT}
                  stroke={isDone && isLiteralGone ? WIRE : "none"}
                  strokeDasharray="2 2"
                />
              );
            })}
            {isDone ? (
              <Label x={SQ_X} y={y + 22} anchor="start" size={8.5} mono weight={700} tone="probe">
                {result[item.key]}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 5: without the key, every partition's index is read. */
function NoKeyScene({ copy, progress }: { copy: Copy; progress: number }) {
  const lit = Math.min(12, Math.floor(phase(progress, 0.1, 0.5) * 12.5));
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.nokey}
      </Label>
      <MonthColumns
        copy={copy}
        base={88}
        height={48}
        fill={(index) => (index < lit ? DEAD_COLOR : FAINT)}
      />
      <CompareRows
        copy={copy}
        y={118}
        pair={NOKEY}
        partitionLabel={copy.rowPartitionAll(NOKEY.partitioned.scanned)}
        shown={progress >= 0.85 ? 2 : progress >= 0.6 ? 1 : 0}
      />
    </Diagram>
  );
}

const RULE_TONES: readonly Tone[] = ["fail", "block", "fail", "probe", "fail"];

/** Chapter 6: the primary key rule, a row with no partition, and the DEFAULT partition's cost. */
function RulesScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = Math.min(copy.rules.length, Math.floor(progress * copy.rules.length * 1.05));
  return (
    <Diagram width={WIDTH} height={128} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.rules}
      </Label>
      {copy.rules.map((rule, index) => (
        <g key={rule.left} opacity={index < shown ? 1 : 0.25}>
          <Label x={X0} y={32 + index * 21} anchor="start" size={9.5} mono tone="on">
            {rule.left}
          </Label>
          {index < shown ? (
            <Label
              x={X1}
              y={32 + index * 21}
              anchor="end"
              size={9.5}
              mono
              weight={700}
              tone={RULE_TONES[index]}
            >
              {rule.right}
            </Label>
          ) : null}
        </g>
      ))}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function PartitionScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "delete") return <DeleteScene copy={copy} progress={progress} />;
  if (scene === "drop") return <DropScene copy={copy} progress={progress} />;
  if (scene === "prune") return <PruneScene copy={copy} progress={progress} />;
  if (scene === "runtime") return <RuntimeScene copy={copy} progress={progress} />;
  if (scene === "nokey") return <NoKeyScene copy={copy} progress={progress} />;
  return <RulesScene copy={copy} progress={progress} />;
}
