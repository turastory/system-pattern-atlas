import { COPY } from "@/entities/pattern/catalog/multi-az/copy";
import { RECORDED } from "@/entities/pattern/catalog/multi-az/recordedRuns";
import {
  A,
  caseOf,
  DELETING,
  endpointsAt,
  eventAt,
  outcomeOf,
  PENDING,
  podsAt,
  READY,
  SLOW_MS,
  ZONES,
  zoneOutOfServiceAt,
  type RecordedCase,
  type SceneId,
} from "@/entities/pattern/catalog/multi-az/simulation";
import {
  binRequests,
  podSlot,
  seconds,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/multi-az/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;
const BIN_MS = 1_000;

const ONE_ZONE = caseOf(RECORDED, "one-zone");
const SPREAD = caseOf(RECORDED, "spread-dns");
const SPREAD_ANY = caseOf(RECORDED, "spread-any");
const GRAY = caseOf(RECORDED, "gray-shift");

/** Recorded windows (ms) and how much faster (below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  "one-zone": { from: -4_000, to: 24_000, slow: 0.25 },
  spread: { from: -4_000, to: 24_000, slow: 0.25 },
  reschedule: { from: -2_000, to: 32_000, slow: 0.22 },
  shift: { from: -4_000, to: 30_000, slow: 0.22 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded k3s run replayed over three zone boxes. */
export function MultiAzScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "reschedule" ? (
        <RescheduleView at={at} copy={copy} />
      ) : (
        <TrafficView scene={scene} at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "all-down" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Zones and pods ---------- */

const BOX_W = 102;
const BOX_X = [12, 125, 238] as const;
const POD = 14;
const GAP = 6;

export function ZoneBox({
  zone,
  y,
  h,
  tone,
  note,
  noteTone,
}: {
  readonly zone: number;
  readonly y: number;
  readonly h: number;
  readonly tone: Tone;
  readonly note?: string;
  readonly noteTone?: Tone;
}) {
  const x = BOX_X[zone] ?? 0;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={BOX_W}
        height={h}
        rx={6}
        fill="none"
        stroke={tone === "idle" ? GRID : toneColor(tone)}
        strokeWidth={tone === "idle" ? 1 : 1.6}
        strokeDasharray={tone === "fail" ? "4 3" : undefined}
      />
      <Label x={x + 7} y={y + 12} anchor="start" size={9} mono>
        {ZONES[zone]}
      </Label>
      {note ? (
        <Label
          x={x + BOX_W - 7}
          y={y + 12}
          anchor="end"
          size={9}
          weight={600}
          tone={noteTone ?? tone}
        >
          {note}
        </Label>
      ) : null}
    </g>
  );
}

function Pods({
  rc,
  at,
  y,
  cutZone,
}: {
  readonly rc: RecordedCase;
  readonly at: number;
  readonly y: number;
  /** A zone whose pods no request reaches from t0 on, or -1. */
  readonly cutZone: number;
}) {
  const ready = new Set(endpointsAt(rc, at));
  const slots = [0, 0, 0];
  return (
    <g>
      {podsAt(rc, at)
        .filter((pod) => pod.zone >= 0)
        .map((pod) => {
          const slot = slots[pod.zone] ?? 0;
          slots[pod.zone] = slot + 1;
          const box = { x: BOX_X[pod.zone] ?? 0, y, w: BOX_W };
          const { x, y: cy } = podSlot(box, slot, POD, GAP);
          const inService = ready.has(pod.pod);
          const unreachable = pod.zone === cutZone && at >= 0;
          const tone: Tone =
            pod.state === DELETING
              ? "idle"
              : unreachable && inService
                ? "fail"
                : inService
                  ? "on"
                  : pod.state === READY || pod.state === PENDING
                    ? "probe"
                    : "idle";
          return (
            <rect
              key={pod.pod}
              x={x - POD / 2}
              y={cy - POD / 2}
              width={POD}
              height={POD}
              rx={3}
              fill={tone === "idle" ? PAPER : toneColor(tone)}
              opacity={pod.state === DELETING ? 0.5 : 1}
              stroke={tone === "idle" ? FAINT : toneColor(tone)}
              strokeWidth={1}
              strokeDasharray={pod.state === DELETING ? "2 2" : undefined}
            />
          );
        })}
    </g>
  );
}

/* ---------- Requests per second ---------- */

function Bars({
  rc,
  strip,
  at,
  y,
  h,
  slowMs,
}: {
  readonly rc: RecordedCase;
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
  readonly h: number;
  readonly slowMs?: number;
}) {
  const bins = binRequests(rc.requests, strip, at, BIN_MS, slowMs);
  const unit = h / rc.load;
  const barW = (strip.w / (strip.to - strip.from)) * BIN_MS - 1.5;
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
      {bins.map((bin) => {
        const x = stripX(strip, bin.from) + 0.75;
        const parts: [number, Tone][] = [
          [bin.ok, "on"],
          [bin.slow, "block"],
          [bin.failed, "fail"],
        ];
        let top = y;
        return (
          <g key={bin.from}>
            {parts.map(([n, tone]) => {
              const height = Math.min(n * unit, top - (y - h));
              top -= height;
              return n > 0 ? (
                <rect
                  key={tone}
                  x={x}
                  y={top}
                  width={barW}
                  height={height}
                  fill={toneColor(tone)}
                  opacity={tone === "on" ? 0.55 : 0.9}
                />
              ) : null;
            })}
          </g>
        );
      })}
    </g>
  );
}

function Marker({
  strip,
  at,
  y,
  h,
  tone,
  label,
  side,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
  readonly h: number;
  readonly tone: Tone;
  readonly label?: string;
  readonly side?: "start" | "end";
}) {
  const x = stripX(strip, at);
  return (
    <g>
      <line x1={x} x2={x} y1={y - h - 4} y2={y + 4} stroke={toneColor(tone)} strokeWidth={1.6} />
      {label ? (
        <Label
          x={side === "end" ? x - 4 : x + 4}
          y={y - h - 6}
          anchor={side ?? "start"}
          size={9}
          mono
          tone={tone}
        >
          {label}
        </Label>
      ) : null}
    </g>
  );
}

function Axis({ strip, y }: { readonly strip: Strip; readonly y: number }) {
  const ticks = [strip.from, 0, strip.to];
  return (
    <g>
      {ticks.map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={y}
          anchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}
          size={8}
          mono
        >
          {`${tick / 1000}s`}
        </Label>
      ))}
    </g>
  );
}

/* ---------- One zone, spread and shift: zones over requests per second ---------- */

const SCENE_CASE: Record<Exclude<SceneId, "reschedule">, RecordedCase> = {
  "one-zone": ONE_ZONE,
  spread: SPREAD,
  shift: GRAY,
};

function TrafficView({
  scene,
  at,
  copy,
}: {
  readonly scene: Exclude<SceneId, "reschedule">;
  readonly at: number;
  readonly copy: Copy;
}) {
  const rc = SCENE_CASE[scene];
  const strip: Strip = { x: 30, w: 296, ...WINDOWS[scene] };
  const isShift = scene === "shift";
  const out = isShift ? eventAt(rc, "shift") : zoneOutOfServiceAt(rc);
  const isOut = out !== null && at >= out;
  const started = at >= 0;
  const failed = rc.requests.filter(
    (request) => request[0] >= 0 && request[0] <= at && request[2] !== 200,
  ).length;
  const slow = rc.requests.filter(
    (request) => request[0] >= 0 && request[0] <= at && request[2] === 200 && request[3] > SLOW_MS,
  ).length;
  const caption = !started
    ? copy.steps.steady
    : scene === "one-zone"
      ? copy.steps.oneZone
      : isShift
        ? isOut
          ? copy.steps.shifted
          : copy.steps.slow
        : isOut
          ? copy.steps.spreadOut
          : copy.steps.spreadCut;
  const zoneATone: Tone = !started ? "on" : isShift ? (isOut ? "idle" : "block") : "fail";
  const zoneANote = !started
    ? undefined
    : isShift
      ? isOut
        ? copy.shifted
        : copy.slow
      : isOut && scene === "spread"
        ? copy.shifted
        : copy.cut;
  const chartY = 168;
  const chartH = 44;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.load(rc.load)}
      </Label>
      {[0, 1, 2].map((zone) => (
        <ZoneBox
          key={zone}
          zone={zone}
          y={26}
          h={64}
          tone={zone === A ? zoneATone : "on"}
          {...(zone === A && zoneANote
            ? { note: zoneANote, noteTone: zoneATone === "idle" ? "idle" : zoneATone }
            : {})}
        />
      ))}
      <Pods rc={rc} at={at} y={46} cutZone={isShift ? -1 : A} />
      <Label x={326} y={110} anchor="end" size={9} mono tone={isShift ? "block" : "fail"}>
        {isShift ? copy.slowCount(slow) : copy.failed(failed)}
      </Label>
      <Bars rc={rc} strip={strip} at={at} y={chartY} h={chartH} slowMs={SLOW_MS} />
      {started ? <Marker strip={strip} at={0} y={chartY} h={chartH} tone="fail" /> : null}
      {isOut && out !== null ? (
        <Marker
          strip={strip}
          at={out}
          y={chartY}
          h={chartH}
          tone="block"
          label={isShift ? copy.shiftAt(seconds(out)) : copy.outAt(seconds(out))}
          side="end"
        />
      ) : null}
      <Axis strip={strip} y={186} />
      <Label x={10} y={210} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- Reschedule: DoNotSchedule against ScheduleAnyway ---------- */

function RescheduleView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const rows = [
    { rc: SPREAD, y: 30, label: "whenUnsatisfiable: DoNotSchedule" },
    { rc: SPREAD_ANY, y: 132, label: "whenUnsatisfiable: ScheduleAnyway" },
  ];
  return (
    <g>
      <Label x={342} y={16} anchor="end" size={10} weight={600} mono tone="on">
        {copy.clock(seconds(Math.max(0, at)))}
      </Label>
      {rows.map(({ rc, y, label }) => {
        const pending = podsAt(rc, at).filter(
          (pod) => pod.state === PENDING && pod.zone < 0,
        ).length;
        const ready = endpointsAt(rc, at).length;
        return (
          <g key={rc.case}>
            <Label x={10} y={y - 14} anchor="start" size={10} weight={600} mono tone="on">
              {label}
            </Label>
            {[0, 1, 2].map((zone) => (
              <ZoneBox
                key={zone}
                zone={zone}
                y={y - 4}
                h={58}
                tone={zone === A && at >= 0 ? "fail" : "on"}
                {...(zone === A && at >= 0 ? { note: copy.cut } : {})}
              />
            ))}
            <Pods rc={rc} at={at} y={y + 16} cutZone={A} />
            <Label
              x={12}
              y={y + 68}
              anchor="start"
              size={9}
              mono
              tone={ready < rc.replicas ? "fail" : "on"}
            >
              {copy.endpoints(ready)}
            </Label>
            {pending > 0 ? (
              <Label x={340} y={y + 68} anchor="end" size={9} weight={600} mono tone="probe">
                {copy.pending(pending)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
