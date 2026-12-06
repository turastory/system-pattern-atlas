import { COPY } from "@/entities/pattern/catalog/sharding/copy";
import {
  HASH,
  HOT_TENANT,
  LOGICAL_MOVED,
  QUERIES,
  RANGE,
  RESHARD,
  SCENE_TIMING,
  SLOW_QUERIES,
  type SceneId,
} from "@/entities/pattern/catalog/sharding/simulation";
import {
  count,
  HOT_COLOR,
  LOGICAL_AFTER,
  LOGICAL_BEFORE,
  msLabel,
  NEW_COLOR,
  percent,
} from "@/entities/pattern/catalog/sharding/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

/** Which of `n` items, shown one after another over the scene, are visible at `progress`. */
const shownCount = (n: number, progress: number) => Math.min(n, Math.floor(progress * n * 1.05));

const BASE = 140;
const PLOT_H = 100;
const ROW_MAX = 70_000;

/** Chapter 1: rows by id range are even, but every new id lands on the last shard. */
function RangeScene({ copy, progress }: { copy: Copy; progress: number }) {
  const load = Math.min(1, progress / 0.4);
  const fresh = Math.max(0, Math.min(1, (progress - 0.45) / 0.45));
  const h = (n: number) => (n / ROW_MAX) * PLOT_H;
  return (
    <Diagram width={WIDTH} height={176} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.range}
      </Label>
      <line x1={X0} x2={X1} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
      {RANGE.rows.map((rows, index) => {
        const x = 40 + index * 76;
        const base = h(rows * load);
        const extra = h(RANGE.newWrites[index]! * fresh);
        const isHot = RANGE.newWrites[index]! > 0;
        return (
          <g key={index}>
            <rect x={x} y={BASE - base} width={44} height={base} fill={FAINT} />
            <rect x={x} y={BASE - base - extra} width={44} height={extra} fill={HOT_COLOR} />
            {fresh > 0 ? (
              <Label
                x={x + 22}
                y={BASE - base - extra - 7}
                size={9}
                mono
                weight={700}
                tone={isHot ? "block" : "idle"}
              >
                {copy.plusRows(count(RANGE.newWrites[index]! * fresh))}
              </Label>
            ) : null}
            <Label x={x + 22} y={BASE + 12} size={9} mono tone="on">
              {copy.shard(index)}
            </Label>
          </g>
        );
      })}
      {progress >= 1 ? (
        <Label x={X0} y={170} anchor="start" size={9.5} mono weight={700} tone="block">
          {copy.maxOverMean(RANGE.newMaxOverMean.toFixed(2))}
        </Label>
      ) : null}
    </Diagram>
  );
}

const GROUP_BASE = 140;
const GROUP_H = 88;
const MEAN_UNIT = GROUP_H / 2.4;

/** One group of four write bars, each drawn against the group's mean. */
function WriteGroup({
  x0,
  title,
  writes,
  progress,
  copy,
}: {
  x0: number;
  title: string;
  writes: readonly number[];
  progress: number;
  copy: Copy;
}) {
  const mean = writes.reduce((a, b) => a + b) / writes.length;
  const meanY = GROUP_BASE - MEAN_UNIT;
  const max = Math.max(...writes);
  return (
    <g>
      <Label x={x0} y={30} anchor="start" size={9} mono tone="on">
        {title}
      </Label>
      <line x1={x0} x2={x0 + 156} y1={GROUP_BASE} y2={GROUP_BASE} stroke={WIRE} strokeWidth={0.8} />
      <line
        x1={x0}
        x2={x0 + 156}
        y1={meanY}
        y2={meanY}
        stroke={INK}
        strokeWidth={0.7}
        strokeDasharray="2 2"
      />
      {writes.map((value, index) => {
        const x = x0 + 4 + index * 34;
        const height = (value / mean) * MEAN_UNIT * progress;
        const isHot = value / mean > 1.5;
        return (
          <g key={index}>
            <rect
              x={x}
              y={GROUP_BASE - height}
              width={22}
              height={height}
              fill={isHot ? HOT_COLOR : NEW_COLOR}
            />
            {progress >= 1 ? (
              <Label
                x={x + 11}
                y={GROUP_BASE - height - 6}
                size={8}
                mono
                weight={value === max ? 700 : 400}
                tone={isHot ? "block" : "probe"}
              >
                {count(value)}
              </Label>
            ) : null}
            <Label x={x + 11} y={GROUP_BASE + 11} size={8} mono tone="on">
              {String(index)}
            </Label>
          </g>
        );
      })}
      <Label x={x0 + 156} y={meanY - 8} anchor="end" size={8} mono>
        {copy.mean}
      </Label>
    </g>
  );
}

/** Chapter 2: hashing the id spreads new users; hashing the tenant still piles up a big tenant. */
function HashScene({ copy, progress }: { copy: Copy; progress: number }) {
  const left = Math.min(1, progress / 0.45);
  const right = Math.max(0, Math.min(1, (progress - 0.5) / 0.45));
  return (
    <Diagram width={WIDTH} height={178} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.hash}
      </Label>
      <WriteGroup
        x0={X0}
        title={copy.newUsers}
        writes={HASH.newWrites}
        progress={left}
        copy={copy}
      />
      <WriteGroup
        x0={186}
        title={copy.orders}
        writes={HOT_TENANT.writes}
        progress={right}
        copy={copy}
      />
      {progress >= 1 ? (
        <Label x={X1} y={172} anchor="end" size={9.5} mono weight={700} tone="block">
          {copy.maxOverMean(HOT_TENANT.maxOverMean.toFixed(2))}
        </Label>
      ) : null}
    </Diagram>
  );
}

const SQUARES_X = 128;

/** Four shard squares: all lit for a scatter, else only `lit`; `slowShard` marks the late one. */
function ShardSquares({
  y,
  asked,
  lit,
  slowShard,
}: {
  y: number;
  asked: number;
  lit: number;
  slowShard?: number;
}) {
  return (
    <g>
      {[0, 1, 2, 3].map((shard) => {
        const isAsked = asked === 4 || shard === lit;
        return (
          <rect
            key={shard}
            x={SQUARES_X + shard * 13}
            y={y}
            width={10}
            height={10}
            fill={isAsked ? (shard === slowShard ? HOT_COLOR : NEW_COLOR) : GRID}
          />
        );
      })}
    </g>
  );
}

/** The shard a one-shard query reads: t-1's shard, or a different id's shard as the loop runs. */
const litShard = (name: string, progress: number) =>
  name === "tenant-newest" ? HOT_TENANT.shard : Math.floor(progress * 12) % 4;

/** Chapter 3: one-shard queries against scatter-gather, then with one shard 20 ms late. */
function ScatterScene({ copy, progress }: { copy: Copy; progress: number }) {
  const slowRows = SLOW_QUERIES.filter((run) => run.name === "by-id" || run.name === "by-email");
  const shown = shownCount(QUERIES.length + slowRows.length, progress);
  return (
    <Diagram width={WIDTH} height={190} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.scatter}
      </Label>
      {QUERIES.map((run, index) => {
        const y = 26 + index * 22;
        const isShown = index < shown;
        const isFan = run.shardsAsked === 4;
        return (
          <g key={run.name} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 5} anchor="start" size={9.5} mono tone="on">
              {copy.queries[run.name]}
            </Label>
            <ShardSquares y={y} asked={run.shardsAsked} lit={litShard(run.name, progress)} />
            <Label x={186} y={y + 5} anchor="start" size={9} mono tone={isFan ? "block" : "idle"}>
              {copy.fetched(run.rowsFetched, run.rowsKept)}
            </Label>
            {isShown ? (
              <Label x={X1} y={y + 5} anchor="end" size={9.5} mono weight={700} tone="probe">
                {copy.ms(msLabel(run.medianMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={X0} y={124} anchor="start" size={10.5} mono>
        {copy.header.slow}
      </Label>
      {slowRows.map((run, index) => {
        const y = 140 + index * 22;
        const isShown = QUERIES.length + index < shown;
        return (
          <g key={run.name} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 5} anchor="start" size={9.5} mono tone="on">
              {copy.queries[run.name]}
            </Label>
            <ShardSquares
              y={y}
              asked={run.shardsAsked}
              lit={litShard(run.name, progress)}
              slowShard={2}
            />
            {isShown ? (
              <Label x={X1} y={y + 5} anchor="end" size={9} mono weight={700} tone="block">
                {copy.medianP95(msLabel(run.medianMs), msLabel(run.p95Ms))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const BAR_X = 132;
const BAR_W = 100;

/** Chapter 4: rows moved going from four shards to five, hash mod N against a hash ring. */
function ReshardScene({ copy, progress }: { copy: Copy; progress: number }) {
  const runs = RESHARD.filter((run) => run.name !== "logical");
  const idealX = BAR_X + 0.2 * BAR_W;
  return (
    <Diagram width={WIDTH} height={112} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.reshard}
      </Label>
      <Label x={idealX} y={28} size={8.5} mono>
        {copy.ideal}
      </Label>
      {runs.map((run, index) => {
        const y = 40 + index * 34;
        const width = run.movedFraction * BAR_W * Math.min(1, progress * 1.2);
        const isBad = run.movedFraction > 0.3;
        return (
          <g key={run.name}>
            <Label x={X0} y={y + 5} anchor="start" size={9.5} mono tone="on">
              {copy.reshard[run.name]}
            </Label>
            <rect x={BAR_X} y={y} width={BAR_W} height={10} fill="none" stroke={WIRE} />
            <rect x={BAR_X} y={y} width={width} height={10} fill={isBad ? HOT_COLOR : NEW_COLOR} />
            {progress >= 0.85 ? (
              <Label
                x={BAR_X}
                y={y + 21}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={isBad ? "block" : "probe"}
              >
                {`${percent(run.movedFraction)}, ${copy.movedRowsMs(count(run.moved), String(run.moveMs))}`}
              </Label>
            ) : null}
          </g>
        );
      })}
      {runs.map((run, index) => (
        <line
          key={run.name}
          x1={idealX}
          x2={idealX}
          y1={index === 0 ? 34 : 40 + index * 34 - 2}
          y2={40 + index * 34 + 11}
          stroke={INK}
          strokeWidth={0.8}
          strokeDasharray="2 2"
        />
      ))}
    </Diagram>
  );
}

const SQUARE = 12;
const STEP = 14;
const GRID_TOP = 26;
const COLUMN_X = (db: number) => 22 + db * 66;

/** Where logical shard `logical` sits in `placement`: its database and its slot in that column. */
function slot(placement: readonly number[], logical: number) {
  const db = placement[logical]!;
  const index = placement.slice(0, logical).filter((other) => other === db).length;
  return {
    x: COLUMN_X(db) + (index % 2) * STEP,
    y: GRID_TOP + Math.floor(index / 2) * STEP,
  };
}

/** Chapter 5: whole logical shards move to the new database; only the placement table changes. */
function LogicalScene({ copy, progress }: { copy: Copy; progress: number }) {
  const t = Math.max(0, Math.min(1, (progress - 0.35) / 0.5));
  const logical = RESHARD.find((run) => run.name === "logical")!;
  return (
    <Diagram width={WIDTH} height={180} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.logical}
      </Label>
      {LOGICAL_BEFORE.map((db, index) => {
        const from = slot(LOGICAL_BEFORE, index);
        const to = slot(LOGICAL_AFTER, index);
        const isMoving = LOGICAL_AFTER[index] !== db;
        return (
          <rect
            key={index}
            x={from.x + (to.x - from.x) * t}
            y={from.y + (to.y - from.y) * t}
            width={SQUARE}
            height={SQUARE}
            fill={isMoving && t > 0 ? NEW_COLOR : FAINT}
          />
        );
      })}
      {[0, 1, 2, 3, 4].map((db) => (
        <Label
          key={db}
          x={COLUMN_X(db) + STEP - 1}
          y={150}
          size={9}
          mono
          tone={db === 4 ? (progress >= 0.3 ? "probe" : "idle") : "on"}
        >
          {copy.db(db)}
        </Label>
      ))}
      {progress >= 1 ? (
        <Label x={X0} y={172} anchor="start" size={9.5} mono weight={700} tone="probe">
          {`${copy.logicalMoved(LOGICAL_MOVED, count(logical.moved))}, ${copy.ms(String(logical.moveMs))}`}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function ShardingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "range") return <RangeScene copy={copy} progress={progress} />;
  if (scene === "hash") return <HashScene copy={copy} progress={progress} />;
  if (scene === "scatter") return <ScatterScene copy={copy} progress={progress} />;
  if (scene === "reshard") return <ReshardScene copy={copy} progress={progress} />;
  return <LogicalScene copy={copy} progress={progress} />;
}
