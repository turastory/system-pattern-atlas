import { COPY } from "@/entities/pattern/catalog/keyset-pagination/copy";
import {
  DRIFT,
  INDEXES,
  KEYSET_RUNS,
  OFFSET_RUNS,
  SCENE_TIMING,
  TIEBREAK,
  type SceneId,
} from "@/entities/pattern/catalog/keyset-pagination/simulation";
import {
  count,
  logBar,
  msLabel,
  pageColor,
} from "@/entities/pattern/catalog/keyset-pagination/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const ROW_MAX = 1_000_000;
const BAR_X = 96;
const BAR_W = 140;
/** The OFFSET scene's labels run up to "1,000,000 rows, 202 ms", so its bars are shorter. */
const OFFSET_BAR_W = 110;

type Copy = (typeof COPY)["ko" | "en"];

/** Which of `n` items, shown one after another over the scene, are visible at `progress`. */
const shownCount = (n: number, progress: number) => Math.min(n, Math.floor(progress * n * 1.05));

/** Chapter 1: rows read by LIMIT/OFFSET at each page depth. */
function OffsetScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = shownCount(OFFSET_RUNS.length, progress);
  return (
    <Diagram width={WIDTH} height={36 + OFFSET_RUNS.length * 24} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.offset}
      </Label>
      {OFFSET_RUNS.map((run, index) => {
        const y = 34 + index * 24;
        const isShown = index < shown;
        return (
          <g key={run.depth} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 5} anchor="start" size={9.5} mono tone="on">
              {copy.depth(count(run.depth))}
            </Label>
            <rect x={BAR_X} y={y} width={OFFSET_BAR_W} height={10} fill="none" stroke={WIRE} />
            <rect
              x={BAR_X}
              y={y}
              width={logBar(isShown ? run.rowsRead : 1, ROW_MAX, OFFSET_BAR_W)}
              height={10}
              fill={isShown ? pageColor(true) : FAINT}
            />
            {isShown ? (
              <Label x={X1} y={y + 5} anchor="end" size={9.5} mono weight={700} tone="block">
                {copy.rowsMs(count(run.rowsRead), msLabel(run.execMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const CELL = 7.6;
const SKIP_X = 100;

/** Chapter 2: page 2 after rows changed, cell by cell; duplicates and missed rows in amber. */
function DriftScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = shownCount(DRIFT.length, progress);
  return (
    <Diagram width={WIDTH} height={44 + DRIFT.length * 40} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.drift}
      </Label>
      {DRIFT.map((run, index) => {
        const y = 34 + index * 40;
        const isShown = index < shown;
        const seen = new Set(run.page1);
        const isOffset = index < 2;
        // Inserts push rows down a page (duplicates); deletes pull rows up past the reader.
        const isDelete = index % 2 === 1;
        const lost = isDelete ? run.skipped : 0;
        const isClean = (isDelete ? run.skipped : run.duplicates) === 0;
        return (
          <g key={run.run} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y} anchor="start" size={10} weight={650}>
              {copy.drift[index]}
            </Label>
            {isShown ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={10}
                mono
                weight={700}
                tone={isClean ? "probe" : "block"}
              >
                {isDelete ? copy.skipped(run.skipped) : copy.duplicates(run.duplicates)}
              </Label>
            ) : null}
            {Array.from({ length: lost }, (_, i) => (
              <rect
                key={`skip-${i}`}
                x={X0 + i * CELL}
                y={y + 10}
                width={CELL - 1.6}
                height={12}
                fill="none"
                stroke={isShown ? pageColor(true) : FAINT}
                strokeDasharray="2 1.5"
              />
            ))}
            {run.page2.map((id, i) => {
              const isDuplicate = seen.has(id);
              return (
                <rect
                  key={id}
                  x={SKIP_X - 50 + i * CELL}
                  y={y + 10}
                  width={CELL - 1.6}
                  height={12}
                  fill={
                    isShown
                      ? isDuplicate
                        ? pageColor(true)
                        : isOffset
                          ? INK
                          : pageColor(false)
                      : FAINT
                  }
                  stroke={PAPER}
                  strokeWidth={0.4}
                />
              );
            })}
          </g>
        );
      })}
    </Diagram>
  );
}

/** Chapter 3: OFFSET against keyset at the same depths. */
function KeysetCompareScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = shownCount(KEYSET_RUNS.length, progress);
  return (
    <Diagram width={WIDTH} height={36 + KEYSET_RUNS.length * 28} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.keyset}
      </Label>
      {KEYSET_RUNS.map((run, index) => {
        const y = 32 + index * 28;
        const offset = OFFSET_RUNS[index]!;
        const isShown = index < shown;
        return (
          <g key={run.depth} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y + 8} anchor="start" size={9.5} mono tone="on">
              {copy.depth(count(run.depth))}
            </Label>
            <rect
              x={BAR_X}
              y={y}
              width={logBar(offset.rowsRead, ROW_MAX, BAR_W)}
              height={7}
              fill={FAINT}
            />
            <rect
              x={BAR_X}
              y={y + 9}
              width={logBar(isShown ? run.rowsRead : 1, ROW_MAX, BAR_W)}
              height={7}
              fill={isShown ? pageColor(false) : FAINT}
            />
            {isShown ? (
              <Label x={X1} y={y + 8} anchor="end" size={9.5} mono weight={700} tone="probe">
                {copy.rowsMs(count(run.rowsRead), msLabel(run.execMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

const SKIP_MAX = 60;

/** Chapter 4: rows missed over 50 pages, cursor on created_at alone against (created_at, id). */
function TiebreakScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Diagram width={WIDTH} height={110} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.tiebreak}
      </Label>
      {TIEBREAK.map((run, index) => {
        const y = 38 + index * 34;
        const skipped = Math.round(run.skipped * progress);
        const isBad = run.skipped > 0;
        return (
          <g key={run.run}>
            <Label x={X0} y={y + 5} anchor="start" size={10} mono weight={650} tone="on">
              {copy.tiebreak[index]}
            </Label>
            <rect x={BAR_X + 30} y={y} width={BAR_W} height={10} fill="none" stroke={WIRE} />
            <rect
              x={BAR_X + 30}
              y={y}
              width={(skipped / SKIP_MAX) * BAR_W}
              height={10}
              fill={pageColor(isBad)}
            />
            <Label
              x={X1}
              y={y + 5}
              anchor="end"
              size={11}
              mono
              weight={700}
              tone={isBad ? "block" : "probe"}
            >
              {copy.skipped(skipped)}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

const BUFFER_MAX = 50_000;

/** Chapter 5: the keyset page at depth 500,000 with no index, (created_at) and (created_at, id). */
function IndexScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = shownCount(INDEXES.length, progress);
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header.index}
      </Label>
      {INDEXES.map((item, index) => {
        const y = 34 + index * 38;
        const isShown = index < shown;
        const isSlow = index === 0;
        return (
          <g key={item.run} opacity={isShown ? 1 : 0.25}>
            <Label x={X0} y={y} anchor="start" size={10} mono weight={650} tone="on">
              {copy.indexes[index]}
            </Label>
            <Label x={X1} y={y} anchor="end" size={9} mono>
              {item.shape.sort ? `${item.shape.scan} + ${item.shape.sort}` : item.shape.scan}
            </Label>
            <rect
              x={X0}
              y={y + 9}
              width={logBar(isShown ? item.buffers : 1, BUFFER_MAX, 200)}
              height={10}
              fill={isShown ? pageColor(isSlow) : FAINT}
            />
            {isShown ? (
              <Label
                x={X1}
                y={y + 14}
                anchor="end"
                size={10}
                mono
                weight={700}
                tone={isSlow ? "block" : "probe"}
              >
                {copy.buffersMs(count(item.buffers), msLabel(item.execMs))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function KeysetScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "offset") return <OffsetScene copy={copy} progress={progress} />;
  if (scene === "drift") return <DriftScene copy={copy} progress={progress} />;
  if (scene === "keyset") return <KeysetCompareScene copy={copy} progress={progress} />;
  if (scene === "tiebreak") return <TiebreakScene copy={copy} progress={progress} />;
  return <IndexScene copy={copy} progress={progress} />;
}
