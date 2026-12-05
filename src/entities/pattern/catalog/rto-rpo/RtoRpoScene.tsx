import { COPY } from "@/entities/pattern/catalog/rto-rpo/copy";
import { RECORDED } from "@/entities/pattern/catalog/rto-rpo/recordedRuns";
import {
  CASE_IDS,
  caseOf,
  eventAt,
  modelMeasure,
  outcomeOf,
  SCENE_CASE,
  servingAgainAt,
  stepEndedAt,
  type CaseId,
  type RecordedCase,
  type SceneId,
} from "@/entities/pattern/catalog/rto-rpo/simulation";
import { binWrites, duration, stripX, type Strip } from "@/entities/pattern/catalog/rto-rpo/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

/** Recorded windows (ms), bin size and how much faster (below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; bin: number; slow: number }> = {
  rto: { from: -3_000, to: 3_000, bin: 250, slow: 0.9 },
  rpo: { from: -9_000, to: 3_000, bin: 500, slow: 0.5 },
  archive: { from: -4_000, to: 3_000, bin: 250, slow: 0.8 },
  async: { from: -2_000, to: 3_000, bin: 200, slow: 1 },
  sync: { from: -2_000, to: 3_000, bin: 200, slow: 1 },
  compare: { from: 0, to: 4_000, bin: 0, slow: 1 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded PostgreSQL run around the loss of region-a. */
export function RtoRpoScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "compare" ? (
        <CompareView progress={Math.min(time, length) / length} copy={copy} />
      ) : (
        <TimelineView scene={scene} at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "lost-since-backup" ? "block" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Regions ---------- */

function RegionBox({
  x,
  name,
  note,
  tone,
}: {
  readonly x: number;
  readonly name: string;
  readonly note: string;
  readonly tone: Tone;
}) {
  return (
    <g>
      <rect
        x={x}
        y={26}
        width={158}
        height={30}
        rx={6}
        fill="none"
        stroke={tone === "idle" ? GRID : toneColor(tone)}
        strokeWidth={tone === "idle" ? 1 : 1.6}
        strokeDasharray={tone === "fail" ? "4 3" : undefined}
      />
      <Label x={x + 8} y={41} anchor="start" size={10} mono>
        {name}
      </Label>
      <Label x={x + 150} y={41} anchor="end" size={10} weight={600} tone={tone}>
        {note}
      </Label>
    </g>
  );
}

/* ---------- Timeline of one case ---------- */

const CHART_Y = 132;
const CHART_H = 58;

function TimelineView({
  scene,
  at,
  copy,
}: {
  readonly scene: Exclude<SceneId, "compare">;
  readonly at: number;
  readonly copy: Copy;
}) {
  const id = SCENE_CASE[scene];
  const rc = caseOf(RECORDED, id);
  const window = WINDOWS[scene];
  const strip: Strip = { x: 30, w: 296, from: window.from, to: window.to };
  const measured = modelMeasure(rc);
  const detected = eventAt(rc, "detected") ?? Infinity;
  const isRestore = id === "backup" || id === "archive";
  const recovered = stepEndedAt(rc, isRestore ? "restore-data" : "promote-data") ?? Infinity;
  const back = servingAgainAt(rc) ?? Infinity;
  const lost = at >= 0;
  const serving = at >= back;
  const caption = !lost
    ? copy.steps.steady
    : at < detected
      ? copy.steps.detect
      : at < recovered
        ? isRestore
          ? copy.steps.restore
          : copy.steps.promote
        : copy.steps.serving;
  const bNote = serving
    ? copy.regionServes
    : lost && at >= detected
      ? isRestore
        ? copy.restoring
        : copy.promoting
      : copy.standby[id];
  const bins = binWrites(rc.requests, strip, at, window.bin);
  const perBin = (100 * window.bin) / 1000;
  const unit = CHART_H / (perBin * 1.15);
  const barW = (strip.w / (strip.to - strip.from)) * window.bin - 1;
  const lostSoFar = rc.requests.filter((r) => r[5] === 1 && r[0] <= at).length;
  const recoveryPoint = -measured.rpoMs;
  const x0 = stripX(strip, 0);
  return (
    <g>
      <Label x={10} y={12} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.load}
      </Label>
      <Label x={342} y={12} anchor="end" size={10} weight={600} tone="on" mono>
        {copy.clock(duration(Math.max(0, at)))}
      </Label>
      <RegionBox
        x={12}
        name="region-a"
        note={lost ? copy.regionLost : copy.regionServes}
        tone={lost ? "fail" : "on"}
      />
      <RegionBox x={182} name="region-b" note={bNote} tone={serving ? "on" : "idle"} />
      <line x1={strip.x} x2={strip.x + strip.w} y1={CHART_Y} y2={CHART_Y} stroke={GRID} />
      {bins.map((bin) => {
        const x = stripX(strip, bin.from) + 0.5;
        const parts: [number, Tone][] = [
          [bin.kept, "on"],
          [bin.lost, "block"],
          [bin.failed, "fail"],
        ];
        let top = CHART_Y;
        return (
          <g key={bin.from}>
            {parts.map(([n, tone]) => {
              const h = Math.min(n * unit, top - (CHART_Y - CHART_H));
              top -= h;
              return n > 0 ? (
                <rect
                  key={tone}
                  x={x}
                  y={top}
                  width={barW}
                  height={h}
                  fill={toneColor(tone)}
                  opacity={tone === "on" ? 0.35 : 0.9}
                />
              ) : null;
            })}
          </g>
        );
      })}
      {rc.backups
        .filter((backup) => backup[0] >= strip.from && backup[0] <= at)
        .map((backup) => (
          <g key={backup[0]}>
            <line
              x1={stripX(strip, backup[0])}
              x2={stripX(strip, backup[0])}
              y1={CHART_Y - CHART_H - 6}
              y2={CHART_Y + 3}
              stroke={toneColor("probe")}
              strokeWidth={1.6}
            />
            <Label
              x={stripX(strip, backup[0]) + 4}
              y={CHART_Y - CHART_H - 8}
              anchor="start"
              size={9}
              tone="probe"
            >
              {copy.backup}
            </Label>
          </g>
        ))}
      {lost ? (
        <line
          x1={x0}
          x2={x0}
          y1={CHART_Y - CHART_H - 6}
          y2={CHART_Y + 3}
          stroke={toneColor("fail")}
          strokeWidth={1.6}
        />
      ) : null}
      <Label x={strip.x} y={CHART_Y + 12} anchor="start" size={8} mono>
        {`${strip.from / 1000}s`}
      </Label>
      <Label x={x0} y={CHART_Y + 12} size={8} mono>
        {copy.loss}
      </Label>
      <Label x={strip.x + strip.w} y={CHART_Y + 12} anchor="end" size={8} mono>
        {`${strip.to / 1000}s`}
      </Label>
      {lost && measured.rpoMs > 0 ? (
        <Bracket
          x1={stripX(strip, recoveryPoint)}
          x2={x0}
          tone="block"
          label={copy.rpo(duration(measured.rpoMs))}
          side="end"
        />
      ) : null}
      {lost && measured.rpoMs === 0 ? (
        <Label x={x0 - 4} y={172} anchor="end" size={10} weight={600} tone="on">
          {copy.rpo("0")}
        </Label>
      ) : null}
      {serving ? (
        <Bracket
          x1={x0}
          x2={stripX(strip, back)}
          tone="fail"
          label={copy.rto(duration(measured.rtoMs))}
          side="start"
        />
      ) : null}
      <Label x={10} y={190} anchor="start" size={10} mono tone={lostSoFar > 0 ? "block" : "idle"}>
        {copy.lost(lostSoFar)}
      </Label>
      <Label x={342} y={190} anchor="end" size={10} mono>
        {copy.commit(duration(rc.summary.commitMedianMs))}
      </Label>
      <Label x={10} y={214} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/** A span under the strip with its label outside the span, toward `side` of the loss line. */
function Bracket({
  x1,
  x2,
  tone,
  label,
  side,
}: {
  readonly x1: number;
  readonly x2: number;
  readonly tone: Tone;
  readonly label: string;
  readonly side: "start" | "end";
}) {
  const y = 158;
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={toneColor(tone)} strokeWidth={2} />
      <line x1={x1} x2={x1} y1={y - 4} y2={y + 4} stroke={toneColor(tone)} strokeWidth={1.4} />
      <line x1={x2} x2={x2} y1={y - 4} y2={y + 4} stroke={toneColor(tone)} strokeWidth={1.4} />
      <Label
        x={side === "end" ? x2 - 4 : x1 + 4}
        y={y + 14}
        anchor={side}
        size={10}
        weight={600}
        tone={tone}
      >
        {label}
      </Label>
    </g>
  );
}

/* ---------- All four cases ---------- */

const ROW_Y = [56, 96, 136, 176] as const;
const RPO_X = 112;
const RPO_W = 120;
const RTO_X = 250;
const RTO_W = 70;

function CompareView({ progress, copy }: { readonly progress: number; readonly copy: Copy }) {
  const rows = CASE_IDS.map((id) => {
    const rc: RecordedCase = caseOf(RECORDED, id);
    return { id, rc, m: modelMeasure(rc), commit: rc.summary.commitMedianMs };
  });
  const maxRpo = Math.max(...rows.map((row) => row.m.rpoMs));
  const maxRto = Math.max(...rows.map((row) => row.m.rtoMs));
  const [head0, head1, head2] = copy.compare.head;
  return (
    <g>
      <Label x={12} y={24} anchor="start" size={10} weight={600} tone="on">
        {head0}
      </Label>
      <Label x={RPO_X} y={24} anchor="start" size={10} weight={600} tone="block">
        {head1}
      </Label>
      <Label x={RTO_X} y={24} anchor="start" size={10} weight={600} tone="fail">
        {head2}
      </Label>
      {rows.map((row, index) => {
        const y = ROW_Y[index] ?? 0;
        const rpoW = (row.m.rpoMs / maxRpo) * RPO_W * progress;
        const rtoW = (row.m.rtoMs / maxRto) * RTO_W * progress;
        return (
          <g key={row.id}>
            <Label x={12} y={y - 6} anchor="start" size={10} weight={600} tone="on">
              {copy.compare.rows[row.id as CaseId]}
            </Label>
            <Label x={12} y={y + 8} anchor="start" size={9} mono>
              {copy.compare.commit(duration(row.commit))}
            </Label>
            <rect x={RPO_X} y={y - 10} width={rpoW} height={9} fill={toneColor("block")} />
            <Label x={RPO_X} y={y + 8} anchor="start" size={9} mono tone="block">
              {duration(row.m.rpoMs * progress)}
            </Label>
            <rect x={RTO_X} y={y - 10} width={rtoW} height={9} fill={toneColor("fail")} />
            <Label x={RTO_X} y={y + 8} anchor="start" size={9} mono tone="fail">
              {duration(row.m.rtoMs * progress)}
            </Label>
          </g>
        );
      })}
    </g>
  );
}
