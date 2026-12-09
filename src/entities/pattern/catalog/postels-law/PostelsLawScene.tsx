import { COPY } from "@/entities/pattern/catalog/postels-law/copy";
import { WORLD_IDS } from "@/entities/pattern/catalog/postels-law/recordedRuns";
import {
  CORPUS,
  GENERATIONS,
  MISTAKES,
  percent,
  rejectedAtEnd,
  SCENE_TIMING,
  type SceneId,
  SPLIT_EXAMPLE,
  WORLDS,
} from "@/entities/pattern/catalog/postels-law/simulation";
import {
  LENIENT_COLOR,
  NEUTRAL_COLOR,
  REJECT_COLOR,
  STRICT_COLOR,
} from "@/entities/pattern/catalog/postels-law/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Chapter 1: the same corpus through a strict and a lenient parser. */
function CorpusScene({ copy, progress }: { copy: Copy; progress: number }) {
  const barX = 82;
  const barW = 254;
  const scale = barW / CORPUS.size;
  const t1 = clamp(progress / 0.4);
  const t2 = clamp((progress - 0.35) / 0.4);
  const isDone = progress >= 0.8;
  const rows = [
    {
      label: copy.strict,
      t: t1,
      parts: [
        { n: CORPUS.strictOk, color: STRICT_COLOR },
        { n: CORPUS.quirky, color: REJECT_COLOR },
      ],
      text: copy.strictRow(CORPUS.strictOk, CORPUS.quirky),
      tone: "probe" as const,
    },
    {
      label: copy.lenient,
      t: t2,
      parts: [
        { n: CORPUS.strictOk, color: NEUTRAL_COLOR },
        { n: CORPUS.quirky, color: LENIENT_COLOR },
      ],
      text: copy.lenientRow(CORPUS.lenientOk, CORPUS.quirky),
      tone: "block" as const,
    },
  ];
  return (
    <Diagram width={WIDTH} height={172} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.corpus}
      </Label>
      {rows.map((row, i) => {
        const y = 32 + i * 42;
        let x = barX;
        return (
          <g key={row.label}>
            <Label x={X0} y={y + 6} anchor="start" size={9.5} mono tone="on">
              {row.label}
            </Label>
            {row.parts.map((part) => {
              const w = part.n * scale * row.t;
              const rect = (
                <rect key={part.color} x={x} y={y} width={w} height={12} fill={part.color} />
              );
              x += part.n * scale;
              return rect;
            })}
            {row.t >= 1 ? (
              <Label x={barX} y={y + 24} anchor="start" size={9} mono weight={700} tone={row.tone}>
                {row.text}
              </Label>
            ) : null}
          </g>
        );
      })}
      {isDone
        ? MISTAKES.map((mistake, i) => (
            <Label
              key={mistake}
              x={X0 + (i % 2) * 172}
              y={132 + Math.floor(i / 2) * 16}
              anchor="start"
              size={9}
              mono
            >
              {`${copy.mistake[mistake]} ${CORPUS.byMistake[mistake]}`}
            </Label>
          ))
        : null}
    </Diagram>
  );
}

const PLOT_LEFT = 34;
const PLOT_RIGHT = 300;
const TOP = 28;
const BASE = 146;
const Y_MAX = 80;
const gx = (gen: number) => PLOT_LEFT + ((gen - 1) / (GENERATIONS - 1)) * (PLOT_RIGHT - PLOT_LEFT);
const gy = (n: number) => BASE - (n / Y_MAX) * (BASE - TOP);

function Axes({ copy }: { copy: Copy }) {
  return (
    <g>
      {[20, 40, 60, 80].map((tick) => (
        <g key={tick}>
          <line
            x1={PLOT_LEFT}
            x2={PLOT_RIGHT}
            y1={gy(tick)}
            y2={gy(tick)}
            stroke={GRID}
            strokeWidth={0.6}
          />
          <Label x={PLOT_LEFT - 5} y={gy(tick)} anchor="end" size={8.5} mono>
            {String(tick)}
          </Label>
        </g>
      ))}
      <line x1={PLOT_LEFT} x2={PLOT_RIGHT} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
      {[1, 10, 20, 30].map((gen) => (
        <Label key={gen} x={gx(gen)} y={BASE + 10} size={8.5} mono tone="on">
          {String(gen)}
        </Label>
      ))}
      <Label x={PLOT_RIGHT} y={BASE + 22} anchor="end" size={8.5} mono>
        {copy.generation}
      </Label>
    </g>
  );
}

const linePoints = (values: readonly number[], shown: number) =>
  values
    .slice(0, shown)
    .map((n, i) => `${gx(i + 1).toFixed(1)},${gy(n).toFixed(1)}`)
    .join(" ");

/** Chapter 2: quirky senders over the generations, lenient start against strict start. */
function DecayScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = Math.max(1, Math.ceil(clamp(progress / 0.8) * GENERATIONS));
  const isDone = progress >= 0.85;
  const lenient = WORLDS.lenient;
  const strict = WORLDS.strict;
  return (
    <Diagram width={WIDTH} height={214} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.decay}
      </Label>
      <Axes copy={copy} />
      <polyline
        points={linePoints(lenient.quirky, shown)}
        fill="none"
        stroke={LENIENT_COLOR}
        strokeWidth={1.6}
      />
      <polyline
        points={linePoints(strict.quirky, shown)}
        fill="none"
        stroke={STRICT_COLOR}
        strokeWidth={1.6}
      />
      {isDone ? (
        <g>
          <Label
            x={PLOT_RIGHT + 4}
            y={gy(lenient.quirky.at(-1)!)}
            anchor="start"
            size={9}
            mono
            weight={700}
            tone="block"
          >
            {copy.ofSenders(lenient.quirky.at(-1)!, lenient.senders)}
          </Label>
          <Label
            x={PLOT_RIGHT + 4}
            y={gy(0) - 9}
            anchor="start"
            size={9}
            mono
            weight={700}
            tone="probe"
          >
            {copy.ofSenders(0, strict.senders)}
          </Label>
          <line x1={X0} x2={X0 + 14} y1={180} y2={180} stroke={LENIENT_COLOR} strokeWidth={1.6} />
          <Label x={X0 + 20} y={180} anchor="start" size={9} mono tone="block">
            {copy.lenientWorld}
          </Label>
          <line
            x1={X0 + 172}
            x2={X0 + 186}
            y1={180}
            y2={180}
            stroke={STRICT_COLOR}
            strokeWidth={1.6}
          />
          <Label x={X0 + 192} y={180} anchor="start" size={9} mono tone="probe">
            {copy.strictWorld}
          </Label>
          <Label x={X0} y={200} anchor="start" size={9} mono weight={700} tone="on">
            {copy.mustTolerate(lenient.newTolerated.at(-1)!, strict.newTolerated.at(-1)!)}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

/** Chapter 3: one strict receiver against the 320 senders of the lenient world. */
function TightenScene({ copy, progress }: { copy: Copy; progress: number }) {
  const world = WORLDS.lenient;
  const rejected = rejectedAtEnd("lenient");
  const cols = 20;
  const step = 9;
  const shown = Math.ceil(clamp(progress / 0.75) * world.senders);
  const isDone = progress >= 0.8;
  // Spread the rejected senders over the grid: index i is rejected when (i * 37) mod 320 < 75.
  const isRejected = (i: number) => (i * 37) % world.senders < rejected;
  return (
    <Diagram width={WIDTH} height={180} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.tighten}
      </Label>
      {Array.from({ length: world.senders }, (_, i) => (
        <circle
          key={i}
          cx={X0 + 4 + (i % cols) * step}
          cy={32 + Math.floor(i / cols) * step}
          r={3}
          fill={i < shown ? (isRejected(i) ? REJECT_COLOR : STRICT_COLOR) : PAPER}
          stroke={i < shown ? "none" : WIRE}
          strokeWidth={0.6}
        />
      ))}
      {isDone ? (
        <g>
          <Label x={196} y={40} anchor="start" size={9.5} mono weight={700} tone="fail">
            {copy.rejected(rejected, world.senders, percent(world.breakage))}
          </Label>
          {(["space-before-colon", "obs-fold", "bare-lf"] as const).map((mistake, i) => (
            <Label key={mistake} x={196} y={62 + i * 16} anchor="start" size={9} mono>
              {`${copy.mistake[mistake]} ${world.breakageBy[mistake]}`}
            </Label>
          ))}
          <circle cx={200} cy={122} r={3} fill={STRICT_COLOR} />
          <Label x={208} y={122} anchor="start" size={8.5} mono>
            {copy.accepted}
          </Label>
          <circle cx={260} cy={122} r={3} fill={REJECT_COLOR} />
          <Label x={268} y={122} anchor="start" size={8.5} mono>
            {copy.rejectedShort}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

function Box({
  x,
  y,
  w,
  h,
  lines,
  tone,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  tone: "on" | "block" | "probe";
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={4} fill={PAPER} stroke={WIRE} strokeWidth={0.9} />
      {lines.map((line, i) => (
        <Label
          key={line}
          x={x + w / 2}
          y={y + 13 + i * 13}
          size={8.5}
          mono
          tone={i === 0 ? "on" : tone}
        >
          {line}
        </Label>
      ))}
    </g>
  );
}

/** Chapter 4: a proxy that keeps the first length and a backend that keeps the last. */
function SplitScene({ copy, progress }: { copy: Copy; progress: number }) {
  const atProxy = progress >= 0.3;
  const atBackend = progress >= 0.6;
  const isDone = progress >= 0.85;
  const dotX = 66 + clamp(progress / 0.6) * (290 - 66);
  return (
    <Diagram width={WIDTH} height={150} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.split}
      </Label>
      <line x1={124} x2={128} y1={54} y2={54} stroke={WIRE} strokeWidth={1} />
      <line x1={232} x2={240} y1={54} y2={54} stroke={WIRE} strokeWidth={1} />
      <rect
        x={X0}
        y={28}
        width={116}
        height={52}
        rx={4}
        fill={PAPER}
        stroke={WIRE}
        strokeWidth={0.9}
      />
      <Label x={X0 + 58} y={44} size={8.5} mono tone="block">
        {`Content-Length: ${SPLIT_EXAMPLE.first}`}
      </Label>
      <Label x={X0 + 58} y={62} size={8.5} mono tone="block">
        {`Content-Length: ${SPLIT_EXAMPLE.last}`}
      </Label>
      <Box
        x={128}
        y={28}
        w={104}
        h={52}
        lines={[copy.proxy, copy.firstValue, atProxy ? copy.bytes(SPLIT_EXAMPLE.first) : ""]}
        tone="block"
      />
      <Box
        x={240}
        y={28}
        w={104}
        h={52}
        lines={[copy.backend, copy.lastValue, atBackend ? copy.bytes(SPLIT_EXAMPLE.last) : ""]}
        tone="block"
      />
      {progress < 0.6 ? <circle cx={dotX} cy={90} r={3.5} fill={LENIENT_COLOR} /> : null}
      {isDone ? (
        <g>
          <Label x={X0} y={112} anchor="start" size={9} mono weight={700} tone="block">
            {copy.splitCount(CORPUS.disagree, CORPUS.size)}
          </Label>
          <Label x={X0} y={130} anchor="start" size={9} mono weight={700} tone="probe">
            {copy.strictSplit(CORPUS.byMistake["conflicting-content-length"])}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}

const WORLD_COLORS = [LENIENT_COLOR, STATE.block.ink, STATE.probe.ink, STRICT_COLOR];
const WORLD_DASH = [undefined, "4 2", "2 2", undefined];

/** Chapter 5: the four worlds, by how many of the first receivers were strict. */
function StrictShareScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = Math.max(1, Math.ceil(clamp(progress / 0.75) * GENERATIONS));
  const isDone = progress >= 0.8;
  return (
    <Diagram width={WIDTH} height={232} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header["strict-share"]}
      </Label>
      <Axes copy={copy} />
      {WORLD_IDS.map((id, i) => (
        <polyline
          key={id}
          points={linePoints(WORLDS[id].quirky, shown)}
          fill="none"
          stroke={WORLD_COLORS[i]}
          strokeWidth={1.6}
          strokeDasharray={WORLD_DASH[i]}
        />
      ))}
      {isDone
        ? WORLD_IDS.map((id, i) => {
            const world = WORLDS[id];
            const y = 178 + i * 14;
            return (
              <g key={id}>
                <line
                  x1={X0}
                  x2={X0 + 14}
                  y1={y}
                  y2={y}
                  stroke={WORLD_COLORS[i]}
                  strokeWidth={1.6}
                  strokeDasharray={WORLD_DASH[i]}
                />
                <Label x={X0 + 20} y={y} anchor="start" size={9} mono>
                  {copy.worldLegend(
                    world.strictAtStart,
                    world.quirky.at(-1)!,
                    percent(world.seedsShareMean),
                  )}
                </Label>
              </g>
            );
          })
        : null}
    </Diagram>
  );
}

/** One chapter's scene, looping the recorded model run. */
export function PostelsLawScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "corpus") return <CorpusScene copy={copy} progress={progress} />;
  if (scene === "decay") return <DecayScene copy={copy} progress={progress} />;
  if (scene === "tighten") return <TightenScene copy={copy} progress={progress} />;
  if (scene === "split") return <SplitScene copy={copy} progress={progress} />;
  return <StrictShareScene copy={copy} progress={progress} />;
}
