import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { COPY } from "@/entities/pattern/catalog/optimistic-locking/copy";
import {
  DEFAULT_PARAMS,
  frameAt,
  simulate,
  type ContentionParams,
  type StrategyRun,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import {
  axisEndMs,
  axisTicks,
  countsAt,
  etag,
  loopAt,
  loopTone,
  progressAt,
  READ_SQL,
  rowAt,
  runEndMs,
  runTone,
  SLOWDOWN,
  writeSqlLines,
  zeroRowEngines,
  type LoopStep,
  type LoopView,
} from "@/entities/pattern/catalog/optimistic-locking/stage";
import { VERIFIED } from "@/entities/pattern/catalog/optimistic-locking/verifiedRuns";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  Node,
  StepBadge,
  TxLane,
  ValueLabel,
} from "@/shared/sim/diagram";
import { INK, MUTED, toneColor, toneInk, type Tone } from "@/shared/sim/palette";
import { ChoiceControl, ControlColumn, ControlColumns, InfoTip } from "@/shared/sim/panel";
import { TimeAxis, TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

type Copy = (typeof COPY)[keyof typeof COPY];
type Layer = "sql" | "http";

const WRITERS = [1, 2, 4, 8, 16] as const;
const ARRIVALS = [100, 1000, 5000] as const;
const THINKS = [20, 200] as const;
const ATTEMPTS = [3, 5, 8] as const;
const DELAYS = [20, 50, 200] as const;
const ENGINES = zeroRowEngines(VERIFIED).join(", ");

interface Settings {
  readonly params: ContentionParams;
  readonly layer: Layer;
}

/** Positions for one diagram size and writer count. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly retries: {
    x: number;
    y: number;
    size: number;
    caption: number;
    anchor: "start" | "end";
  };
  readonly chip: { x: number; w: number; font: number };
  readonly rowY: (writer: number) => number;
  readonly rowH: number;
  readonly endSize: number;
  readonly scale: TimeScale;
  readonly axisY: number;
  readonly axisSize: number;
  readonly record: { x: number; y: number; w: number; h: number; font: number; value: number };
  readonly chain: {
    top: number;
    badgeX: number;
    textX: number;
    r: number;
    font: number;
    line: number;
    gap: number;
    loopX: number;
  };
}

/** `text` broken into two lines before `marker`. */
function splitBefore(text: string, marker: string): string[] {
  const at = text.indexOf(marker);
  return at < 0 ? [text] : [text.slice(0, at), text.slice(at + 1)];
}

/** Lines of each loop step: statement lines, then the result, then an optional note. */
function stepLines(layer: Layer, view: LoopView, copy: Copy) {
  const name = (writer: number) => copy.writer(writer);
  const expected = view.write?.expected ?? view.read?.version ?? 1;
  const read: string[] = layer === "sql" ? splitBefore(READ_SQL, " FROM ") : ["GET /documents/1"];
  const write: string[] =
    layer === "sql" ? writeSqlLines(expected) : ["PUT /documents/1", `If-Match: ${etag(expected)}`];
  const readResult = view.read
    ? copy.results.read(
        name(view.read.writer),
        layer === "sql" ? `version = ${view.read.version}` : `ETag: ${etag(view.read.version)}`,
      )
    : null;
  let writeResult: string | null = null;
  if (view.write) {
    const who = name(view.write.writer);
    if (view.write.ok)
      writeResult = layer === "sql" ? copy.results.sqlOk(who) : copy.results.httpOk(who);
    else if (view.write.gaveUp) writeResult = copy.results.gaveUp(who);
    else
      writeResult =
        layer === "sql" ? copy.results.sqlConflict(who) : copy.results.httpConflict(who);
  }
  const lost = view.write !== null && !view.write.ok;
  const note = layer === "sql" ? (lost ? copy.observed(ENGINES) : null) : copy.precondition;
  const backoffResult = view.backoff
    ? copy.results.backoff(name(view.backoff.writer), view.backoff.delayMs)
    : null;
  return [
    { step: 1 as const, statement: read, result: readResult, note: null },
    { step: 2 as const, statement: write, result: writeResult, note },
    {
      step: 3 as const,
      statement: [`sleep(retryDelayMs(${view.backoff?.failures ?? "n"}))`],
      result: backoffResult,
      note: null,
    },
  ];
}

/** Lines a step block always keeps room for, so blocks don't move while the run plays. */
const BLOCK_LINES: Record<LoopStep, Record<Layer, number>> = {
  1: { sql: 3, http: 2 },
  2: { sql: 5, http: 4 },
  3: { sql: 2, http: 2 },
};

function chainHeight(layer: Layer, line: number, gap: number): number {
  return (
    ([1, 2, 3] as const).reduce((sum, step) => sum + BLOCK_LINES[step][layer] * line, 0) + gap * 2
  );
}

/** Writer rows at the left with the retries over them; the record and the loop at the right. */
function wideLayout(writers: number, endMs: number, layer: Layer): Layout {
  const pitch = Math.min(40, 320 / writers);
  const rowsTop = 120;
  const axisY = rowsTop + pitch * writers + 10;
  const chainTop = 166;
  const chain = {
    top: chainTop,
    badgeX: 678,
    textX: 700,
    r: 12,
    font: 12.5,
    line: 17,
    gap: 16,
    loopX: 650,
  };
  const chainEnd = chainTop + chainHeight(layer, chain.line, chain.gap);
  return {
    width: 1000,
    height: Math.max(axisY + 34, chainEnd + 6),
    retries: { x: 20, y: 52, size: 34, caption: 13, anchor: "start" },
    chip: { x: 20, w: 38, font: Math.min(12, pitch * 0.5) },
    rowY: (writer) => rowsTop + pitch * writer + pitch / 2,
    rowH: Math.min(10, pitch * 0.45),
    endSize: pitch < 24 ? 10.5 : 12,
    scale: { x: 72, w: 470, maxMs: endMs },
    axisY,
    axisSize: 11,
    record: { x: 664, y: 14, w: 316, h: 132, font: 15, value: 40 },
    chain,
  };
}

/** The record and the retries on top, the writer rows under them, the loop at the bottom. */
function narrowLayout(writers: number, endMs: number): Layout {
  const pitch = Math.min(34, 288 / writers);
  const rowsTop = 124;
  const axisY = rowsTop + pitch * writers + 8;
  const chainTop = axisY + 50;
  const chain = {
    top: chainTop,
    badgeX: 26,
    textX: 46,
    r: 11,
    font: 12,
    line: 17,
    gap: 13,
    loopX: 8,
  };
  return {
    width: 400,
    height: chainTop + chainHeight("sql", chain.line, chain.gap) + 4,
    retries: { x: 392, y: 60, size: 30, caption: 12, anchor: "end" },
    chip: { x: 8, w: 32, font: Math.min(11, pitch * 0.5) },
    rowY: (writer) => rowsTop + pitch * writer + pitch / 2,
    rowH: Math.min(9, pitch * 0.45),
    endSize: 10,
    scale: { x: 50, w: 278, maxMs: endMs },
    axisY,
    axisSize: 10,
    record: { x: 8, y: 10, w: 186, h: 108, font: 13, value: 32 },
    chain,
  };
}

/** An option label with a dot in the tone of the run it would play. */
function OptionLabel({
  children,
  tone,
  title,
}: {
  readonly children: ReactNode;
  readonly tone: Tone;
  readonly title: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px]" title={title}>
      {children}
      <span
        aria-hidden="true"
        className="inline-block size-1.5 rounded-full"
        style={{ backgroundColor: toneColor(tone) }}
      />
      <span className="sr-only">{title}</span>
    </span>
  );
}

export function OptimisticLockingDemo() {
  const copy = COPY[useLocale()];
  const [settings, setSettings] = useState<Settings>({ params: DEFAULT_PARAMS, layer: "sql" });
  // Model time in ms; the model runs at 1/SLOWDOWN of the stage clock and holds at the end.
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const { params, layer } = settings;
  const both = useMemo(() => simulate(params), [params]);
  const run = both.optimistic;
  const endMs = runEndMs(run);
  const progress = progressAt(run, now);
  const status: StageStatus = {
    text: copy.status(progress.commits, params.writers),
    tone: progress.gaveUp > 0 ? "fail" : progress.backingOff > 0 ? "block" : "ok",
  };

  // Event playback: any frame length works, there is no fixed step to carry.
  useStageClock((ms) => setNow((value) => Math.min(endMs, value + ms / SLOWDOWN)), now, status);

  const restart = (change: Partial<ContentionParams>) => {
    setSettings((current) => ({ ...current, params: { ...current.params, ...change } }));
    setNow(0);
  };

  /** How the run would end with one setting changed, for the option dots. */
  const ends = useMemo(() => {
    const endOf = (change: Partial<ContentionParams>) => {
      const other = simulate({ ...params, ...change }).optimistic;
      return {
        tone: runTone(other),
        title: copy.retriesSub(other.summary.conflicts, other.summary.gaveUp),
      };
    };
    return endOf;
  }, [params, copy]);

  const L = narrow
    ? narrowLayout(params.writers, axisEndMs(run))
    : wideLayout(params.writers, axisEndMs(run), layer);
  const counts = countsAt(run, now);
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";

  const choice = <K extends keyof ContentionParams>(
    key: K,
    values: readonly ContentionParams[K][],
    format: (value: ContentionParams[K]) => string,
  ) =>
    values.map((value) => {
      const end = ends({ [key]: value } as Partial<ContentionParams>);
      return {
        value,
        label: (
          <OptionLabel tone={end.tone} title={end.title}>
            {format(value)}
          </OptionLabel>
        ),
      };
    });

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-now={Math.round(now)}
        data-end={endMs}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <Writers run={run} now={now} layout={L} copy={copy} />
          <ValueLabel
            x={L.retries.x}
            y={L.retries.y}
            size={L.retries.size}
            captionSize={L.retries.caption}
            anchor={L.retries.anchor}
            caption={copy.retries}
            value={counts.retries}
            sub={copy.retriesSub(counts.conflicts, progress.gaveUp)}
            tone={progress.gaveUp > 0 ? "fail" : counts.retries > 0 ? "block" : "on"}
          />
          <Record run={run} now={now} layer={layer} layout={L} copy={copy} />
          <Loop view={loopAt(run, now)} layer={layer} layout={L} copy={copy} />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,1.5fr) minmax(0,1fr) minmax(0,0.8fr)">
            <ControlColumn title={copy.writersTitle} restarts>
              <ChoiceControl<number>
                label={copy.writers}
                param="writers"
                value={params.writers}
                options={choice("writers", WRITERS, String)}
                onChange={(writers) => restart({ writers })}
              />
              <ChoiceControl<number>
                label={copy.arrival}
                param="arrivalSpreadMs"
                tip={copy.arrivalTip}
                value={params.arrivalSpreadMs}
                options={choice("arrivalSpreadMs", ARRIVALS, (ms) => `${ms}ms`)}
                onChange={(arrivalSpreadMs) => restart({ arrivalSpreadMs })}
              />
              <ChoiceControl<number>
                label={copy.think}
                param="thinkMs"
                tip={copy.thinkTip}
                value={params.thinkMs}
                options={choice("thinkMs", THINKS, (ms) => `${ms}ms`)}
                onChange={(thinkMs) => restart({ thinkMs })}
              />
            </ControlColumn>
            <ControlColumn title={copy.retryTitle} restarts>
              <ChoiceControl<number>
                label={copy.attempts}
                param="maxAttempts"
                tip={copy.attemptsTip}
                value={params.maxAttempts}
                options={choice("maxAttempts", ATTEMPTS, String)}
                onChange={(maxAttempts) => restart({ maxAttempts })}
              />
              <ChoiceControl<number>
                label={copy.delay}
                param="baseDelayMs"
                tip={copy.delayTip}
                value={params.baseDelayMs}
                options={choice("baseDelayMs", DELAYS, (ms) => `${ms}ms`)}
                onChange={(baseDelayMs) => restart({ baseDelayMs })}
              />
            </ControlColumn>
            <ControlColumn title={copy.layerTitle}>
              <ChoiceControl<Layer>
                label={copy.layer}
                param={copy.layerParam[layer]}
                tip={copy.layerTip[layer]}
                value={layer}
                options={(["sql", "http"] as const).map((value) => ({
                  value,
                  label: <span className="font-mono text-[11px]">{copy.layers[value]}</span>,
                }))}
                onChange={(next) => setSettings((current) => ({ ...current, layer: next }))}
              />
            </ControlColumn>
          </ControlColumns>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.footer(VERIFIED.date, pg, mysql)}
              <InfoTip text={copy.footerTip} />
            </p>
            <p className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
              <span>{copy.related}</span>
              <RelatedLink
                slug="pessimistic-locking"
                kind="pattern"
                name={copy.links["pessimistic-locking"]}
                result={copy.pessimisticResult(both.pessimistic.summary.maxWaitMs)}
                title={copy.pessimisticTitle}
              />
              <RelatedLink
                slug="lost-update"
                kind="concept"
                name={copy.links["lost-update"]}
                result={copy.lostUpdateResult}
              />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function RelatedLink({
  slug,
  kind,
  name,
  result,
  title,
}: {
  readonly slug: string;
  readonly kind: "pattern" | "concept";
  readonly name: string;
  readonly result: string;
  readonly title?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Link
        to={patternPath({ slug, kind })}
        className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
      >
        {name}
      </Link>
      <span className="font-mono text-[11px] text-slate-500" title={title}>
        {result}
      </span>
    </span>
  );
}

/** One row per writer on a shared time axis, with a marker for now under the rows. */
function Writers({
  run,
  now,
  layout: L,
  copy,
}: {
  readonly run: StrategyRun;
  readonly now: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const nowX = timeX(L.scale, now);
  return (
    <g>
      {run.arrivals.map((_, writer) => {
        const row = rowAt(run, writer, now);
        const y = L.rowY(writer);
        return (
          <g key={writer} data-writer={writer + 1}>
            <TxLane
              x={L.chip.x}
              y={y}
              w={L.chip.w}
              label={copy.writer(writer)}
              chipWidth={L.chip.w}
              fontSize={L.chip.font}
              tone={row.tone}
            />
            <TimeRow
              scale={L.scale}
              y={y}
              h={L.rowH}
              spans={row.spans}
              marks={row.marks}
              end={
                row.end === null
                  ? undefined
                  : row.end.kind === "commit"
                    ? `v${row.end.version}`
                    : copy.rowEnd.gaveUp
              }
              endTone={row.end?.kind === "gave-up" ? "fail" : "on"}
              endSize={L.endSize}
            />
          </g>
        );
      })}
      <TimeAxis scale={L.scale} y={L.axisY} ticks={axisTicks(L.scale.maxMs)} size={L.axisSize} />
      <path
        d={`M${nowX - 4} ${L.axisY - 6}L${nowX + 4} ${L.axisY - 6}L${nowX} ${L.axisY}Z`}
        fill={INK}
      />
    </g>
  );
}

/** The document, with its committed version (or ETag) large. */
function Record({
  run,
  now,
  layer,
  layout: L,
  copy,
}: {
  readonly run: StrategyRun;
  readonly now: number;
  readonly layer: Layer;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { x, y, w, h, font, value } = L.record;
  const version = frameAt(run, now).version;
  const words = copy.record[layer];
  const headerY = y + font + 5;
  return (
    <g data-version={version}>
      <Node x={x + w / 2} y={y + h / 2} w={w} h={h} radius={10} role="store" />
      <Glyph kind="database" x={x + 18} y={headerY} scale={0.6} />
      <text
        x={x + 34}
        y={headerY}
        fontSize={font}
        fontWeight={700}
        dominantBaseline="middle"
        fill={INK}
        className="font-mono"
      >
        {words.name}
        {words.sub ? (
          <tspan fontSize={font - 3} fontWeight={400} fill={MUTED} dx={8}>
            {words.sub}
          </tspan>
        ) : null}
      </text>
      <Label x={x + w / 2} y={headerY + font * 1.75} size={font - 2} mono>
        {words.field}
      </Label>
      <ValueLabel
        x={x + w / 2}
        y={y + h - value * 0.6 - 4}
        size={value}
        value={layer === "sql" ? version : etag(version)}
      />
    </g>
  );
}

/** The three steps of updateDocument, with the newest event of each and a loop back to the read. */
function Loop({
  view,
  layer,
  layout: L,
  copy,
}: {
  readonly view: LoopView;
  readonly layer: Layer;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const C = L.chain;
  const blocks = stepLines(layer, view, copy);
  const placed = blocks.map((block, index) => ({
    ...block,
    y:
      C.top +
      blocks
        .slice(0, index)
        .reduce((sum, earlier) => sum + BLOCK_LINES[earlier.step][layer] * C.line + C.gap, 0),
  }));
  const first = placed[0]?.y ?? C.top;
  const last = placed[2]?.y ?? C.top;
  const left = C.badgeX - C.r - 2;
  return (
    <g>
      <Lane
        points={[
          [left, last],
          [C.loopX, last],
          [C.loopX, first],
          [left, first],
        ]}
        tone={view.current === 3 ? "block" : "idle"}
        weight={1.4}
        dashed
      />
      {placed.map((block) => {
        const tone = loopTone(view, block.step);
        const resultY = block.y + block.statement.length * C.line;
        return (
          <g key={block.step} data-loop-step={block.step}>
            {view.current === block.step ? (
              <circle
                cx={C.badgeX}
                cy={block.y}
                r={C.r + 4}
                fill="none"
                stroke={INK}
                strokeWidth={1.4}
              />
            ) : null}
            <StepBadge x={C.badgeX} y={block.y} n={block.step} r={C.r} tone={tone} />
            {block.statement.map((line, index) => (
              <text
                key={index}
                x={C.textX}
                y={block.y + index * C.line}
                fontSize={C.font}
                dominantBaseline="middle"
                fill={INK}
                className="font-mono"
                xmlSpace="preserve"
              >
                {line}
              </text>
            ))}
            {block.result ? (
              <text
                x={C.textX}
                y={resultY}
                fontSize={C.font}
                fontWeight={600}
                dominantBaseline="middle"
                fill={toneInk(tone === "idle" ? "on" : tone)}
                className="font-mono tabular-nums"
                xmlSpace="preserve"
              >
                {block.result}
              </text>
            ) : null}
            {block.note ? (
              <Label x={C.textX} y={resultY + C.line} size={C.font - 2} anchor="start" mono>
                {block.note}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
