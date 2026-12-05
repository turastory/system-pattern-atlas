import { COPY } from "@/entities/pattern/catalog/disaster-recovery-strategies/copy";
import { RECORDED } from "@/entities/pattern/catalog/disaster-recovery-strategies/recordedRuns";
import {
  caseOf,
  eventAt,
  lostWrites,
  outcomeOf,
  phaseAt,
  READER_B,
  STRATEGIES,
  stepSpans,
  type SceneId,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/simulation";
import {
  binRequests,
  duration,
  stripX,
  type Bin,
  type Strip,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import type { Step, Strategy } from "@/snippets/disaster-recovery-strategies/recoveryRunbook";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

/** Recorded windows (ms), write bin size and how much faster (below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; bin: number; slow: number }> = {
  "backup-restore": { from: -8_000, to: 2_500, bin: 250, slow: 0.6 },
  "pilot-light": { from: -2_000, to: 2_500, bin: 100, slow: 1.2 },
  "warm-standby": { from: -2_000, to: 2_500, bin: 100, slow: 1.2 },
  "active-active": { from: -2_000, to: 2_500, bin: 100, slow: 1.2 },
  compare: { from: 0, to: 1_600, bin: 0, slow: 2 },
};

type Copy = (typeof COPY)[keyof typeof COPY];
type StateKey = keyof Copy["state"];

/** One chapter's scene: a recorded recovery of two emulated Regions, or all four compared. */
export function DisasterRecoveryStrategiesScene({ scene }: { readonly scene: SceneId }) {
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
        <CompareView at={at} copy={copy} />
      ) : (
        <TimelineView strategy={scene} at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "restored-with-loss" ? "block" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Regions ---------- */

/** What region-b runs in each phase of a strategy's recovery: [app, database]. */
function regionB(strategy: Strategy, phase: Step | "detect" | "done" | null): [StateKey, StateKey] {
  const before: Record<Strategy, [StateKey, StateKey]> = {
    "backup-restore": ["off", "backupOnly"],
    "pilot-light": ["off", "replica"],
    "warm-standby": ["small", "replica"],
    "active-active": ["serving", "replica"],
  };
  const [app, db] = before[strategy];
  switch (phase) {
    case null:
    case "detect":
      return [app, db];
    case "restore-data":
      return [app, "restoring"];
    case "promote-data":
      return [strategy === "active-active" ? "serving" : app, "promoting"];
    case "start-app":
      return ["starting", "primary"];
    case "route":
    case "done":
      return ["serving", "primary"];
  }
}

const STATE_TONE: Record<StateKey, Tone> = {
  off: "idle",
  starting: "probe",
  small: "on",
  serving: "on",
  backupOnly: "idle",
  restoring: "probe",
  replica: "idle",
  promoting: "probe",
  primary: "on",
  lost: "fail",
};

function RegionBox({
  x,
  name,
  app,
  db,
  copy,
}: {
  readonly x: number;
  readonly name: string;
  readonly app: StateKey;
  readonly db: StateKey;
  readonly copy: Copy;
}) {
  const isLost = app === "lost";
  const isServing = app === "serving" && db === "primary";
  return (
    <g>
      <rect
        x={x}
        y={22}
        width={158}
        height={52}
        rx={6}
        fill="none"
        stroke={isLost ? toneColor("fail") : isServing ? toneColor("on") : GRID}
        strokeWidth={isLost || isServing ? 1.6 : 1}
        strokeDasharray={isLost ? "4 3" : undefined}
      />
      <Label x={x + 8} y={36} anchor="start" size={10} weight={600} mono>
        {name}
      </Label>
      {(
        [
          [copy.app, app, 52],
          [copy.db, db, 66],
        ] as const
      ).map(([label, state, y]) => (
        <g key={label}>
          <Label x={x + 8} y={y} anchor="start" size={9}>
            {label}
          </Label>
          <Label x={x + 150} y={y} anchor="end" size={10} weight={600} tone={STATE_TONE[state]}>
            {copy.state[state]}
          </Label>
        </g>
      ))}
    </g>
  );
}

/* ---------- Timeline of one strategy ---------- */

const WRITE_Y = 132;
const WRITE_H = 42;
const READ_Y = 160;
const READ_H = 16;

function Bars({
  bins,
  strip,
  base,
  height,
  perBin,
  bin,
}: {
  readonly bins: readonly Bin[];
  readonly strip: Strip;
  readonly base: number;
  readonly height: number;
  readonly perBin: number;
  readonly bin: number;
}) {
  const unit = height / (perBin * 1.2);
  const barW = Math.max(1, (strip.w / (strip.to - strip.from)) * bin - 1);
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={base} y2={base} stroke={GRID} />
      {bins.map((item) => {
        const x = stripX(strip, item.from) + 0.5;
        const parts: [number, Tone][] = [
          [item.kept, "on"],
          [item.lost, "block"],
          [item.failed, "fail"],
        ];
        let top = base;
        return (
          <g key={item.from}>
            {parts.map(([n, tone]) => {
              const h = Math.min(n * unit, top - (base - height));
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
    </g>
  );
}

function TimelineView({
  strategy,
  at,
  copy,
}: {
  readonly strategy: Strategy;
  readonly at: number;
  readonly copy: Copy;
}) {
  const rc = caseOf(RECORDED, strategy);
  const window = WINDOWS[strategy];
  const strip: Strip = { x: 44, w: 290, from: window.from, to: window.to };
  const phase = phaseAt(rc, at);
  const isLost = at >= 0;
  const [bApp, bDb] = regionB(strategy, phase);
  const writes = binRequests(rc.requests, 0, strip, at, window.bin);
  const readBin = window.bin * 2;
  const reads = binRequests(
    rc.requests.filter((r) => r[6] === READER_B),
    1,
    strip,
    at,
    readBin,
  );
  const lostSoFar = rc.requests.filter((r) => r[5] === 1 && r[0] <= at).length;
  const failedReads = rc.requests.filter(
    (r) => r[6] === READER_B && r[1] === 1 && r[3] === 0 && r[0] <= at,
  ).length;
  const recovered = eventAt(rc, "recovered") ?? Infinity;
  const x0 = stripX(strip, 0);
  const caption =
    phase === null
      ? strategy === "active-active"
        ? copy.phase.steadyAa
        : copy.phase.steady
      : copy.phase[phase];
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
        app={isLost ? "lost" : "serving"}
        db={isLost ? "lost" : "primary"}
        copy={copy}
      />
      <RegionBox x={182} name="region-b" app={bApp} db={bDb} copy={copy} />
      <Label x={10} y={WRITE_Y - 4} anchor="start" size={9}>
        {copy.writes}
      </Label>
      <Bars
        bins={writes}
        strip={strip}
        base={WRITE_Y}
        height={WRITE_H}
        perBin={(100 * window.bin) / 1000}
        bin={window.bin}
      />
      <Label x={10} y={READ_Y - 4} anchor="start" size={9}>
        {copy.reads}
      </Label>
      <Bars
        bins={reads}
        strip={strip}
        base={READ_Y}
        height={READ_H}
        perBin={(10 * readBin) / 1000}
        bin={readBin}
      />
      {rc.backups
        .filter((backup) => backup[0] >= strip.from && backup[0] <= at)
        .map((backup) => (
          <line
            key={backup[0]}
            x1={stripX(strip, backup[0])}
            x2={stripX(strip, backup[0])}
            y1={WRITE_Y - WRITE_H - 4}
            y2={WRITE_Y + 2}
            stroke={toneColor("probe")}
            strokeWidth={1.6}
          />
        ))}
      {isLost ? (
        <line
          x1={x0}
          x2={x0}
          y1={WRITE_Y - WRITE_H - 4}
          y2={READ_Y + 2}
          stroke={toneColor("fail")}
          strokeWidth={1.6}
        />
      ) : null}
      <Label x={strip.x} y={READ_Y + 12} anchor="start" size={8} mono>
        {`${strip.from / 1000}s`}
      </Label>
      <Label x={x0} y={READ_Y + 12} size={8} mono>
        0s
      </Label>
      <Label x={strip.x + strip.w} y={READ_Y + 12} anchor="end" size={8} mono>
        {`${strip.to / 1000}s`}
      </Label>
      <Label x={10} y={192} anchor="start" size={10} mono tone={lostSoFar > 0 ? "block" : "idle"}>
        {copy.lost(lostSoFar)}
      </Label>
      <Label x={176} y={192} size={10} mono tone={failedReads > 0 ? "fail" : "idle"}>
        {copy.failedReads(failedReads)}
      </Label>
      {at >= recovered ? (
        <Label x={342} y={192} anchor="end" size={10} weight={600} mono tone="fail">
          {copy.rto(duration(rc.summary.rtoMs))}
        </Label>
      ) : null}
      <Label x={10} y={214} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- All four strategies ---------- */

const ROW_Y = [56, 96, 136, 176] as const;
const GANTT: Strip = { x: 112, w: 200, from: 0, to: 1_600 };
const STEP_TONE: Record<Step | "detect", Tone> = {
  detect: "idle",
  "restore-data": "block",
  "promote-data": "probe",
  "start-app": "on",
  route: "on",
};
const LEGEND: readonly (Step | "detect")[] = [
  "detect",
  "restore-data",
  "promote-data",
  "start-app",
  "route",
];

function CompareView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  return (
    <g>
      <Label x={12} y={12} anchor="start" size={10} weight={600} tone="on">
        {copy.compareHead}
      </Label>
      {[0, 500, 1_000, 1_500].map((ms) => (
        <g key={ms}>
          <line
            x1={stripX(GANTT, ms)}
            x2={stripX(GANTT, ms)}
            y1={37}
            y2={41}
            stroke={GRID}
            strokeWidth={0.8}
          />
          <Label x={stripX(GANTT, ms)} y={28} size={8} mono>
            {`${ms / 1000}s`}
          </Label>
        </g>
      ))}
      {STRATEGIES.map((strategy, index) => {
        const rc = caseOf(RECORDED, strategy);
        const y = ROW_Y[index] ?? 0;
        const detected = eventAt(rc, "detected") ?? 0;
        const recovered = eventAt(rc, "recovered") ?? Infinity;
        const lost = lostWrites(rc);
        const segments: { step: Step | "detect"; from: number; to: number }[] = [
          { step: "detect", from: 0, to: detected },
          ...stepSpans(rc),
        ];
        return (
          <g key={strategy}>
            <Label x={12} y={y - 2} anchor="start" size={10} weight={600} tone="on">
              {copy.strategy[strategy]}
            </Label>
            <Label
              x={12}
              y={y + 11}
              anchor="start"
              size={9}
              mono
              tone={lost > 0 ? "block" : "idle"}
            >
              {copy.lost(lost)}
            </Label>
            {segments
              .filter((segment) => segment.from <= at)
              .map((segment) =>
                segment.to > segment.from ? (
                  <rect
                    key={segment.step}
                    x={stripX(GANTT, segment.from)}
                    y={y - 9}
                    width={stripX(GANTT, Math.min(segment.to, at)) - stripX(GANTT, segment.from)}
                    height={12}
                    fill={toneColor(STEP_TONE[segment.step])}
                    opacity={segment.step === "detect" ? 0.5 : 0.85}
                  />
                ) : (
                  <rect
                    key={segment.step}
                    x={stripX(GANTT, segment.from) - 1}
                    y={y - 12}
                    width={2}
                    height={18}
                    fill={toneColor("on")}
                  />
                ),
              )}
            {at >= recovered ? (
              <Label x={stripX(GANTT, recovered) + 6} y={y + 1} anchor="start" size={9} mono>
                {duration(rc.summary.rtoMs)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {LEGEND.map((step, index) => (
        <g key={step}>
          <rect
            x={12 + index * 66 + (step === "route" ? 4 : 0)}
            y={step === "route" ? 198 : 200}
            width={step === "route" ? 2 : 10}
            height={step === "route" ? 12 : 8}
            fill={toneColor(STEP_TONE[step])}
            opacity={step === "detect" ? 0.5 : 0.85}
          />
          <Label x={26 + index * 66} y={207} anchor="start" size={9}>
            {copy.step[step]}
          </Label>
        </g>
      ))}
    </g>
  );
}
