import {
  binRequests,
  podSlot,
  seconds,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/multi-az/stage";
import { COPY } from "@/entities/pattern/catalog/static-stability/copy";
import { RECORDED } from "@/entities/pattern/catalog/static-stability/recordedRuns";
import {
  backToFullAt,
  caseOf,
  endpointsAt,
  eventAt,
  outcomeOf,
  podsAt,
  rejected,
  timedOut,
  ZONE_COUNTS,
  zoneOutOfServiceAt,
  zoneRow,
  type RecordedCase,
  type SceneId,
} from "@/entities/pattern/catalog/static-stability/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const HOLD_MS = 1_800;
const BIN_MS = 1_000;
/** The load needs this many pods: 60 requests a second over 12 per pod. */
const NEED = 5;

const REACTIVE = caseOf(RECORDED, "reactive");
const PREPROV = caseOf(RECORDED, "preprov");
const CP_DOWN = caseOf(RECORDED, "cp-down");

const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  reactive: { from: -4_000, to: 34_000, slow: 0.2 },
  "control-plane": { from: -4_000, to: 34_000, slow: 0.2 },
  preprov: { from: -4_000, to: 34_000, slow: 0.2 },
  /** The last scene is not a recording: two phases of 2.6 s each on a 0 to 1 clock. */
  zones: { from: 0, to: 5_200, slow: 1 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded k3s run, or the capacity arithmetic for the last chapter. */
export function StaticStabilityScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "zones" ? (
        <ZonesView at={at} copy={copy} />
      ) : (
        <RunView scene={scene} at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "short-until-replaced" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Recorded runs ---------- */

const BOX_W = 102;
const BOX_X = [12, 125, 238] as const;
const POD = 13;
const GAP = 6;

const SCENE_CASE: Record<Exclude<SceneId, "zones">, RecordedCase> = {
  reactive: REACTIVE,
  "control-plane": CP_DOWN,
  preprov: PREPROV,
};

function RunView({
  scene,
  at,
  copy,
}: {
  readonly scene: Exclude<SceneId, "zones">;
  readonly at: number;
  readonly copy: Copy;
}) {
  const rc = SCENE_CASE[scene];
  const isCp = scene === "control-plane";
  const strip: Strip = { x: 30, w: 296, ...WINDOWS[scene] };
  const started = at >= 0;
  const out = isCp ? null : zoneOutOfServiceAt(rc);
  const full = scene === "reactive" ? backToFullAt(rc) : null;
  const scaleAt = isCp ? eventAt(rc, "scale") : null;
  const inService = new Set(endpointsAt(rc, at));
  const readyCount = isCp ? rc.replicas : inService.size;
  const caption = !started
    ? copy.steps.steady
    : isCp
      ? copy.steps.cpDown
      : out === null || at < out
        ? copy.steps.cut
        : scene === "preprov"
          ? copy.steps.absorbed
          : full !== null && at >= full
            ? copy.steps.replaced
            : copy.steps.short;
  const zonesY = isCp ? 44 : 26;
  const slots = [0, 0, 0];
  const chartY = 172;
  const chartH = 42;
  const bins = binRequests(rc.requests, strip, at, BIN_MS);
  const unit = chartH / rc.load;
  const barW = (strip.w / (strip.to - strip.from)) * BIN_MS - 1.2;
  return (
    <g>
      {isCp ? (
        <g>
          <rect
            x={12}
            y={6}
            width={328}
            height={22}
            rx={5}
            fill="none"
            stroke={toneColor(started ? "fail" : "on")}
            strokeWidth={1.6}
            strokeDasharray={started ? "4 3" : undefined}
          />
          <Label x={20} y={21} anchor="start" size={9} mono tone={started ? "fail" : "on"}>
            {copy.controlPlane}
          </Label>
          {started ? (
            <Label x={332} y={21} anchor="end" size={9} weight={600} tone="fail">
              {copy.killed}
            </Label>
          ) : null}
        </g>
      ) : (
        <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
          {copy.load}
        </Label>
      )}
      {[0, 1, 2].map((zone) => {
        const cut = zone === 0 && started && !isCp;
        const x = BOX_X[zone] ?? 0;
        return (
          <g key={zone}>
            <rect
              x={x}
              y={zonesY}
              width={BOX_W}
              height={isCp ? 52 : 70}
              rx={6}
              fill="none"
              stroke={toneColor(cut ? "fail" : "on")}
              strokeWidth={1.5}
              strokeDasharray={cut ? "4 3" : undefined}
            />
            <Label x={x + 7} y={zonesY + 12} anchor="start" size={9} mono>
              {`zone-${"abc"[zone]}`}
            </Label>
            {cut ? (
              <Label
                x={x + BOX_W - 7}
                y={zonesY + 12}
                anchor="end"
                size={9}
                weight={600}
                tone="fail"
              >
                {copy.cut}
              </Label>
            ) : null}
          </g>
        );
      })}
      {podsAt(rc, at)
        .filter((pod) => pod.zone >= 0)
        .map((pod) => {
          const slot = slots[pod.zone] ?? 0;
          slots[pod.zone] = slot + 1;
          const { x, y } = podSlot(
            { x: BOX_X[pod.zone] ?? 0, y: zonesY + 20, w: BOX_W },
            slot,
            POD,
            GAP,
          );
          const listed = isCp || inService.has(pod.pod);
          const tone: Tone =
            pod.state === 3
              ? "idle"
              : pod.zone === 0 && started && listed && !isCp
                ? "fail"
                : listed
                  ? "on"
                  : pod.state === 0
                    ? "probe"
                    : "idle";
          return (
            <rect
              key={pod.pod}
              x={x - POD / 2}
              y={y - POD / 2}
              width={POD}
              height={POD}
              rx={3}
              fill={tone === "idle" ? PAPER : toneColor(tone)}
              stroke={tone === "idle" ? FAINT : toneColor(tone)}
              opacity={pod.state === 3 ? 0.5 : 1}
              strokeDasharray={pod.state === 3 ? "2 2" : undefined}
            />
          );
        })}
      <Label x={12} y={112} anchor="start" size={9} mono tone={readyCount < NEED ? "fail" : "on"}>
        {copy.ready(readyCount, NEED)}
      </Label>
      <Label x={340} y={112} anchor="end" size={9} mono tone="block">
        {copy.counts(
          rejected(rc, 0, Math.min(at, strip.to)).length,
          timedOut(rc, 0, Math.min(at, strip.to)).length,
        )}
      </Label>
      <line
        x1={strip.x}
        x2={strip.x + strip.w}
        y1={chartY}
        y2={chartY}
        stroke={GRID}
        strokeWidth={1}
      />
      {bins.map((bin) => {
        const x = stripX(strip, bin.from) + 0.6;
        let top = chartY;
        const rejectedHere = rc.requests.filter(
          (request) =>
            request[0] >= bin.from &&
            request[0] < Math.min(bin.from + BIN_MS, at) &&
            request[2] === 503,
        ).length;
        const parts: [number, Tone][] = [
          [bin.ok, "on"],
          [rejectedHere, "block"],
          [bin.failed - rejectedHere, "fail"],
        ];
        return (
          <g key={bin.from}>
            {parts.map(([n, tone]) => {
              const height = Math.min(n * unit, top - (chartY - chartH));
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
      {started ? <Tick strip={strip} at={0} y={chartY} h={chartH} tone="fail" /> : null}
      {out !== null && at >= out ? (
        <Tick
          strip={strip}
          at={out}
          y={chartY}
          h={chartH}
          tone="block"
          label={copy.outAt(seconds(out))}
          anchor="end"
        />
      ) : null}
      {full !== null && at >= full ? (
        <Tick
          strip={strip}
          at={full}
          y={chartY}
          h={chartH}
          tone="on"
          label={copy.fullAt(seconds(full))}
          anchor="start"
        />
      ) : null}
      {scaleAt !== null && at >= scaleAt ? (
        <Tick
          strip={strip}
          at={scaleAt}
          y={chartY}
          h={chartH}
          tone="fail"
          label={copy.scaleFailed(seconds(scaleAt))}
          anchor="start"
        />
      ) : null}
      {[strip.from, 0, strip.to].map((tick, index) => (
        <Label
          key={tick}
          x={stripX(strip, tick)}
          y={chartY + 16}
          anchor={index === 0 ? "start" : index === 2 ? "end" : "middle"}
          size={8}
          mono
        >
          {`${tick / 1000}s`}
        </Label>
      ))}
      <Label x={10} y={212} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

function Tick({
  strip,
  at,
  y,
  h,
  tone,
  label,
  anchor,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
  readonly h: number;
  readonly tone: Tone;
  readonly label?: string;
  readonly anchor?: "start" | "end";
}) {
  const x = stripX(strip, at);
  return (
    <g>
      <line x1={x} x2={x} y1={y - h - 4} y2={y + 4} stroke={toneColor(tone)} strokeWidth={1.6} />
      {label ? (
        <Label
          x={anchor === "end" ? x - 3 : x + 3}
          y={y - h - 6}
          anchor={anchor ?? "start"}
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

/* ---------- Zones: the extra capacity a zone loss needs ---------- */

function ZonesView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const lost = at >= 2_600;
  const rowH = 44;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.zonesHeader}
      </Label>
      <Label x={342} y={16} anchor="end" size={9} weight={600} tone={lost ? "fail" : "on"}>
        {lost ? copy.oneLost : copy.allUp}
      </Label>
      {ZONE_COUNTS.map((zones, row) => {
        const { extra, usedWhenAllUp } = zoneRow(zones);
        const y = 34 + row * rowH;
        const cellGap = 4;
        const width = 200;
        const cellW = (width - (zones - 1) * cellGap) / zones;
        const cellH = 22;
        return (
          <g key={zones}>
            <Label x={12} y={y + 15} anchor="start" size={10} mono tone="on">
              {copy.zonesRow(zones)}
            </Label>
            {Array.from({ length: zones }, (_, zone) => {
              const x = 64 + zone * (cellW + cellGap);
              const isLost = lost && zone === 0;
              const used = isLost ? 0 : lost ? 1 : usedWhenAllUp;
              return (
                <g key={zone}>
                  <rect
                    x={x}
                    y={y}
                    width={cellW}
                    height={cellH}
                    rx={3}
                    fill="none"
                    stroke={toneColor(isLost ? "fail" : "on")}
                    strokeDasharray={isLost ? "3 2" : undefined}
                  />
                  {used > 0 ? (
                    <rect
                      x={x}
                      y={y + cellH * (1 - used)}
                      width={cellW}
                      height={cellH * used}
                      rx={2}
                      fill={toneColor(lost ? "block" : "on")}
                      opacity={0.6}
                    />
                  ) : null}
                </g>
              );
            })}
            <Label x={340} y={y + 15} anchor="end" size={10} weight={600} mono tone="on">
              {copy.extra(Math.round(extra * 100))}
            </Label>
          </g>
        );
      })}
    </g>
  );
}
