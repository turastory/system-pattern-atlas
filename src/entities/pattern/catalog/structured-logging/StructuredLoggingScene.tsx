import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/structured-logging/copy";
import {
  BENCH,
  INJECT,
  JOIN,
  LINES,
  QUERY,
  type QueryResult,
  SCENE_TIMING,
  type SceneId,
  SIZE,
  TRUTH,
} from "@/entities/pattern/catalog/structured-logging/simulation";
import {
  FALSE,
  fit,
  IDLE,
  MATCHED,
  MISSED,
  share,
  shortTime,
} from "@/entities/pattern/catalog/structured-logging/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { PAPER } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const LINE_CHARS = 70;

type Copy = (typeof COPY)["ko" | "en"];
type Mark = "match" | "miss" | "false" | "none";

const MARK_COLOR: Record<Mark, string> = {
  match: MATCHED,
  miss: MISSED,
  false: FALSE,
  none: IDLE,
};

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

/** One log line: a colour mark at the left once `shown`, the text in mono. */
function LogRow({
  y,
  text,
  mark,
  shown,
  children,
}: {
  y: number;
  text: string;
  mark: Mark;
  shown: boolean;
  children?: ReactNode;
}) {
  return (
    <g>
      <rect x={X0} y={y - 5} width={3.5} height={10} fill={shown ? MARK_COLOR[mark] : IDLE} />
      <Label x={X0 + 8} y={y} anchor="start" size={7.3} mono tone={shown ? "on" : "idle"}>
        {children ?? fit(text, LINE_CHARS)}
      </Label>
    </g>
  );
}

/** A query's outcome: name and counts on one line, a bar of correct, false and missed below. */
function ResultRow({
  copy,
  y,
  label,
  result,
  progress,
}: {
  copy: Copy;
  y: number;
  label: string;
  result: Pick<QueryResult, "found" | "misses" | "falseMatches">;
  progress: number;
}) {
  const unit = (X1 - X0) / (TRUTH.users + 4);
  const falses = result.falseMatches.length;
  const correct = result.found - falses;
  const grow = share(progress, 1);
  const segments: [number, string][] = [
    [correct * grow, MATCHED],
    [falses * grow, FALSE],
    [result.misses.length * grow, MISSED],
  ];
  let x = X0;
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={8} mono tone="on">
        {label}
      </Label>
      {progress >= 1 ? (
        <Label
          x={X1}
          y={y}
          anchor="end"
          size={7.5}
          mono
          weight={700}
          tone={falses + result.misses.length > 0 ? "fail" : "probe"}
        >
          {copy.result(result.found, TRUTH.users, result.misses.length, falses)}
        </Label>
      ) : null}
      {segments.map(([n, color]) => {
        const w = n * unit;
        const rect =
          w > 0 ? <rect key={color} x={x} y={y + 6} width={w} height={6} fill={color} /> : null;
        x += w;
        return rect;
      })}
    </g>
  );
}

/** Chapter 1: printf lines, the grep's verdict on each, then the two greps' outcomes. */
function GrepScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows: [string, Mark][] = [
    [shortTime(LINES.printf("access")), "match"],
    [shortTime(LINES.printf("timeout")), "miss"],
    [shortTime(LINES.printf("tricky")), "false"],
    [shortTime(INJECT.forgedLine), "false"],
  ];
  const bars = progress >= 1 ? 1 : Math.max(0, (progress - 0.55) / 0.45);
  return (
    <Frame copy={copy} scene="grep" height={130}>
      {rows.map(([text, mark], i) => (
        <LogRow
          key={i}
          y={26 + i * 13}
          text={text}
          mark={mark}
          shown={progress >= ((i + 1) / rows.length) * 0.5}
        />
      ))}
      <ResultRow
        copy={copy}
        y={86}
        label={copy.method.grepNaive}
        result={QUERY.grepNaive}
        progress={bars}
      />
      <ResultRow
        copy={copy}
        y={110}
        label={copy.method.grepAnchored}
        result={QUERY.grepAnchored}
        progress={bars}
      />
    </Frame>
  );
}

/** Chunks of `text`, `size` characters each. */
function chunks(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

/** Chapter 2: the same request in printf.log (two lines) and in json.log (one line). */
function InjectScene({ copy, progress }: { copy: Copy; progress: number }) {
  const printf = [shortTime(INJECT.queryLine), shortTime(INJECT.forgedLine.replace(/^\d+:/, ""))];
  const json = chunks(INJECT.jsonLine, LINE_CHARS - 2).slice(0, 4);
  const printfLines = SIZE[0].lines.toLocaleString("en-US");
  const jsonLines = SIZE[2].lines.toLocaleString("en-US");
  return (
    <Frame copy={copy} scene="inject" height={132}>
      <Label x={X0} y={26} anchor="start" size={8.5} mono tone="on">
        {copy.inject.printf}
      </Label>
      <Label x={X1} y={26} anchor="end" size={8} mono>
        {copy.lines(printfLines)}
      </Label>
      <LogRow y={39} text={printf[0]!} mark="none" shown={progress >= 0.15} />
      <LogRow y={52} text={printf[1]!} mark="false" shown={progress >= 0.35} />
      <Label x={X0} y={70} anchor="start" size={8.5} mono tone="on">
        {copy.inject.json}
      </Label>
      <Label x={X1} y={70} anchor="end" size={8} mono>
        {copy.lines(jsonLines)}
      </Label>
      {progress >= 0.55 ? (
        <rect x={X0} y={77} width={3.5} height={json.length * 10} fill={MATCHED} />
      ) : null}
      {json.map((part, i) => (
        <Label
          key={i}
          x={X0 + 8}
          y={82 + i * 10}
          anchor="start"
          size={7.3}
          mono
          tone={progress >= 0.55 ? "on" : "idle"}
        >
          {part}
        </Label>
      ))}
      {progress >= 1 ? (
        <Label x={X1} y={126} anchor="end" size={8.5} mono weight={700} tone="probe">
          {copy.inject.outcome(INJECT.u0666FiveXx)}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: jq over JSON fields and grep over slog text, then bytes per event. */
function JsonScene({ copy, progress }: { copy: Copy; progress: number }) {
  const bars = share(progress / 0.5, 1);
  const sizes = Math.max(0, (progress - 0.5) / 0.5);
  const maxBytes = Math.max(...SIZE.map((s) => s.bytesPerEvent));
  const sizeLabel: Record<(typeof SIZE)[number]["file"], string> = {
    "printf.log": copy.bench.BenchmarkPrintf,
    "text.log": copy.bench.BenchmarkSlogText,
    "json.log": copy.bench.BenchmarkSlogJSON,
  };
  return (
    <Frame copy={copy} scene="json" height={134}>
      <ResultRow copy={copy} y={28} label={copy.method.jq} result={QUERY.jq} progress={bars} />
      <ResultRow
        copy={copy}
        y={52}
        label={copy.method.grepText}
        result={QUERY.grepText}
        progress={bars}
      />
      <Label x={X0} y={78} anchor="start" size={8.5} mono tone="on">
        {copy.size.title}
      </Label>
      {SIZE.map((s, i) => {
        const y = 92 + i * 14;
        const w = share(s.bytesPerEvent, maxBytes) * 190 * sizes;
        return (
          <g key={s.file}>
            <Label x={X0} y={y} anchor="start" size={8} mono>
              {sizeLabel[s.file]}
            </Label>
            <rect x={96} y={y - 4} width={w} height={8} fill={i === 2 ? MATCHED : IDLE} />
            {sizes >= 1 ? (
              <Label x={96 + w + 6} y={y} anchor="start" size={8} mono tone="on">
                {copy.size.unit(s.bytesPerEvent)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Frame>
  );
}

/** Chapter 4: ns per log call, bars growing to each benchmark's median. */
function CostScene({ copy, progress }: { copy: Copy; progress: number }) {
  const max = Math.max(...BENCH.map((b) => b.nsPerOp));
  return (
    <Frame copy={copy} scene="cost" height={100}>
      {BENCH.map((b, i) => {
        const y = 28 + i * 15;
        const w = Math.max(1, share(b.nsPerOp, max) * 180 * share(progress, 1));
        return (
          <g key={b.name}>
            <Label x={X0} y={y} anchor="start" size={8} mono tone="on">
              {copy.bench[b.name]}
            </Label>
            <rect
              x={100}
              y={y - 4}
              width={w}
              height={8}
              fill={b.name === "BenchmarkPrintf" ? IDLE : MATCHED}
            />
            {progress >= 1 ? (
              <Label x={100 + w + 6} y={y} anchor="start" size={8} mono tone="on">
                {copy.ns(b.nsPerOp)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Frame>
  );
}

/** Chapter 5: the orders lines that overlap one failed gateway request, then the one it called. */
function JoinScene({ copy, progress }: { copy: Copy; progress: number }) {
  const n = JOIN.candidates[0]!;
  const perRow = 13;
  const pitch = 15;
  const shownTime = Math.round(n * share(progress / 0.5, 1));
  const isById = progress >= 0.65;
  const matchIndex = Math.floor(n / 2);
  const error = String(JOIN.example.orders.error);
  return (
    <Frame copy={copy} scene="join" height={124}>
      <rect x={X0} y={30} width={86} height={16} rx={2} fill={FALSE} />
      <Label x={X0 + 43} y={38} size={8.5} mono weight={700}>
        <tspan fill={PAPER}>{copy.join.gateway}</tspan>
      </Label>
      <Label x={120} y={25} anchor="start" size={8} mono>
        {copy.join.orders}
      </Label>
      {Array.from({ length: n }, (_, i) => {
        const x = 120 + (i % perRow) * pitch;
        const y = 32 + Math.floor(i / perRow) * 12;
        let fill = IDLE;
        if (i < shownTime) fill = MISSED;
        if (isById) fill = i === matchIndex ? MATCHED : IDLE;
        return <rect key={i} x={x} y={y} width={11} height={8} rx={1} fill={fill} />;
      })}
      <Label x={X0} y={78} anchor="start" size={8.5} mono tone="block">
        {copy.join.byTime(shownTime)}
      </Label>
      {isById ? (
        <Label x={X0} y={94} anchor="start" size={8.5} mono weight={700} tone="probe">
          {copy.join.byId(error)}
        </Label>
      ) : null}
      {progress >= 1 ? (
        <Label x={X0} y={112} anchor="start" size={8.5} mono>
          {copy.join.outcome(JOIN.failed, JOIN.candidatesMin, JOIN.candidatesMax)}
        </Label>
      ) : null}
    </Frame>
  );
}

/** The JSON line with the keys a user filter needs coloured: present in blue, renamed in red. */
function KeyedLine({ y, text, shown }: { y: number; text: string; shown: boolean }) {
  const short = fit(text.replace(/"time":"[^"]*",/, ""), LINE_CHARS);
  const parts = short.split(/("user_id"|"status"|"route"|"userId"|"code"|"path")/);
  return (
    <LogRow y={y} text={short} mark={/"userId"/.test(text) ? "miss" : "match"} shown={shown}>
      {parts.map((part, i) => {
        const isKey = i % 2 === 1;
        if (!isKey || !shown) return <tspan key={i}>{part}</tspan>;
        const isRenamed = /userId|code|path/.test(part);
        return (
          <tspan key={i} fill={isRenamed ? FALSE : MATCHED} fontWeight={700}>
            {part}
          </tspan>
        );
      })}
    </LogRow>
  );
}

/** Chapter 6: the timeout path's line with the agreed keys and with its own, then jq on both. */
function DriftScene({ copy, progress }: { copy: Copy; progress: number }) {
  const bars = Math.max(0, (progress - 0.4) / 0.6);
  return (
    <Frame copy={copy} scene="drift" height={122}>
      <Label x={X0} y={24} anchor="start" size={8} mono tone="on">
        {copy.drift.json}
      </Label>
      <KeyedLine y={36} text={LINES.json("timeout")} shown={progress >= 0.1} />
      <Label x={X0} y={52} anchor="start" size={8} mono tone="on">
        {copy.drift.drift}
      </Label>
      <KeyedLine y={64} text={LINES.drift("timeout")} shown={progress >= 0.25} />
      <ResultRow copy={copy} y={84} label={copy.method.jq} result={QUERY.jq} progress={bars} />
      <ResultRow
        copy={copy}
        y={106}
        label={copy.method.jqDrift}
        result={QUERY.jqDrift}
        progress={bars}
      />
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function StructuredLoggingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "grep") return <GrepScene copy={copy} progress={progress} />;
  if (scene === "inject") return <InjectScene copy={copy} progress={progress} />;
  if (scene === "json") return <JsonScene copy={copy} progress={progress} />;
  if (scene === "cost") return <CostScene copy={copy} progress={progress} />;
  if (scene === "join") return <JoinScene copy={copy} progress={progress} />;
  return <DriftScene copy={copy} progress={progress} />;
}
