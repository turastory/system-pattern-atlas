import { COPY } from "@/entities/pattern/catalog/outlier-detection/copy";
import { RECORDED } from "@/entities/pattern/catalog/outlier-detection/recordedRuns";
import {
  B,
  BACKOFF_UNTIL,
  caseOf,
  COUNT_UNTIL,
  ejectedHostsAt,
  ejections,
  HOSTS,
  isOk,
  outcomeOf,
  towardB,
  type RecordedCase,
  type RecordedRequest,
  type SceneId,
} from "@/entities/pattern/catalog/outlier-detection/simulation";
import {
  hostYs,
  seconds,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/outlier-detection/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

const GRAY = caseOf(RECORDED, "gray-none");
const UNEJECT = caseOf(RECORDED, "consec-uneject");
const CONSEC = caseOf(RECORDED, "consec");
const PARTIAL = caseOf(RECORDED, "partial-consec");
const PERCENT = caseOf(RECORDED, "partial-pct");
const CAP = caseOf(RECORDED, "cap-default");
const SHARED = caseOf(RECORDED, "shared-down");

/** Recorded windows (ms) and how much slower (or faster, below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  gray: { from: -1_000, to: COUNT_UNTIL, slow: 0.7 },
  consecutive: { from: -1_000, to: COUNT_UNTIL, slow: 0.8 },
  backoff: { from: -1_000, to: BACKOFF_UNTIL, slow: 0.3 },
  percentage: { from: -1_000, to: COUNT_UNTIL, slow: 0.8 },
  cap: { from: -1_000, to: COUNT_UNTIL, slow: 0.8 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded Envoy run replayed on a time strip. */
export function OutlierDetectionScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "gray" ? (
        <GrayView at={at} copy={copy} />
      ) : scene === "consecutive" ? (
        <ConsecutiveView at={at} copy={copy} />
      ) : scene === "backoff" ? (
        <BackoffView at={at} copy={copy} />
      ) : scene === "percentage" ? (
        <PercentageView at={at} copy={copy} />
      ) : (
        <CapView at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "missed" || outcome === "capped" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Requests on a strip ---------- */

function Requests({
  requests,
  strip,
  y,
  now,
}: {
  readonly requests: readonly RecordedRequest[];
  readonly strip: Strip;
  readonly y: number;
  readonly now: number;
}) {
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
      {shownRequests(requests, strip, now).map((request) => {
        const x = stripX(strip, request[0]);
        return (
          <line
            key={`${request[0]}-${request[1]}`}
            x1={x}
            x2={x}
            y1={y - 5}
            y2={y + 5}
            stroke={toneColor(isOk(request) ? "on" : "fail")}
            strokeWidth={1.1}
          />
        );
      })}
    </g>
  );
}

/** Ejection windows of `host` that started by `now`, as bands under the strip. */
function Ejections({
  rc,
  host,
  strip,
  y,
  now,
}: {
  readonly rc: RecordedCase;
  readonly host: number;
  readonly strip: Strip;
  readonly y: number;
  readonly now: number;
}) {
  return (
    <g>
      {ejections(rc, host, strip.to)
        .filter((window) => window.from <= now)
        .map((window) => (
          <rect
            key={window.from}
            x={stripX(strip, window.from)}
            y={y + 7}
            width={Math.max(
              1,
              stripX(strip, Math.min(window.to, now)) - stripX(strip, window.from),
            )}
            height={4}
            fill={toneColor("block")}
          />
        ))}
    </g>
  );
}

function Tick({
  strip,
  at,
  y,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
}) {
  const x = stripX(strip, at);
  return (
    <line x1={x} x2={x} y1={y - 10} y2={y + 10} stroke={toneColor("fail")} strokeWidth={1.8} />
  );
}

function Cursor({
  strip,
  at,
  ys,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly ys: readonly number[];
}) {
  const x = stripX(strip, at);
  return (
    <g>
      {ys.map((y) => (
        <line key={y} x1={x} x2={x} y1={y - 10} y2={y + 12} stroke={FAINT} strokeWidth={0.8} />
      ))}
    </g>
  );
}

function Axis({
  strip,
  y,
  ticks,
}: {
  readonly strip: Strip;
  readonly y: number;
  readonly ticks: readonly number[];
}) {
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

const failedBy = (requests: readonly RecordedRequest[], now: number) =>
  requests.filter((request) => request[0] >= 0 && request[0] <= now && !isOk(request)).length;
const ejectionsBy = (rc: RecordedCase, host: number, now: number) =>
  ejections(rc, host).filter((window) => window.from <= now).length;

/* ---------- Gray: the health check keeps passing while b fails ---------- */

const ENVOY = { x: 66, y: 84 } as const;
const HOST_X = 280;
const HOST_Y = hostYs(HOSTS.length, 30, 138);

function GrayView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.gray };
  const broken = at >= 0;
  return (
    <g>
      <Label x={10} y={14} anchor="start" size={10} weight={600} tone="on">
        {copy.grayHeader}
      </Label>
      {HOSTS.map((host, index) => {
        const isB = index === B;
        const y = HOST_Y[index] ?? 0;
        return (
          <g key={host}>
            <Lane
              points={[
                [ENVOY.x + 36, ENVOY.y],
                [HOST_X - 26, y],
              ]}
              tone={isB && broken ? "fail" : "on"}
              weight={1.2}
            />
            <Node
              x={HOST_X}
              y={y}
              w={48}
              h={20}
              radius={4}
              role="service"
              label={host}
              fontSize={10}
              {...(isB && broken ? { tone: "fail" as const } : {})}
            />
          </g>
        );
      })}
      <Node
        x={ENVOY.x}
        y={ENVOY.y}
        w={72}
        h={30}
        radius={6}
        role="gate"
        label="Envoy"
        fontSize={11}
      />
      <Label x={ENVOY.x} y={ENVOY.y + 30} size={10} mono tone={broken ? "fail" : "idle"}>
        {copy.failed(failedBy(GRAY.requests, at))}
      </Label>
      <Label x={HOST_X + 30} y={160} anchor="end" size={9} mono tone="on">
        {copy.healthChecks}
      </Label>
      <Label x={30} y={170} anchor="start" size={9}>
        {copy.toB}
      </Label>
      <Requests requests={towardB(GRAY)} strip={strip} y={186} now={at} />
      {broken ? <Tick strip={strip} at={0} y={186} /> : null}
      <Cursor strip={strip} at={at} ys={[186]} />
      <Axis strip={strip} y={207} ticks={[strip.from, 0, strip.to]} />
      <Label x={10} y={222} anchor="start" size={11} weight={600} tone="on">
        {broken ? copy.graySteps.broken : copy.graySteps.steady}
      </Label>
    </g>
  );
}

/* ---------- Two recorded cases of b, one row each ---------- */

function Row({
  rc,
  label,
  note,
  y,
  at,
  strip,
  copy,
}: {
  readonly rc: RecordedCase;
  readonly label: string;
  readonly note?: string;
  readonly y: number;
  readonly at: number;
  readonly strip: Strip;
  readonly copy: Copy;
}) {
  const toB = towardB(rc);
  return (
    <g>
      <Label x={30} y={y - 30} anchor="start" size={9} weight={600} tone="on" mono>
        {label}
      </Label>
      {note ? (
        <Label x={30} y={y - 17} anchor="start" size={9}>
          {note}
        </Label>
      ) : null}
      <Requests requests={toB} strip={strip} y={y} now={at} />
      <Ejections rc={rc} host={B} strip={strip} y={y} now={at} />
      {at >= 0 ? <Tick strip={strip} at={0} y={y} /> : null}
      <Label x={30} y={y + 24} anchor="start" size={9} mono tone="block">
        {copy.ejections(ejectionsBy(rc, B, at))}
      </Label>
      <Label x={326} y={y + 24} anchor="end" size={9} mono tone="fail">
        {copy.failed(failedBy(toB, at))}
      </Label>
    </g>
  );
}

function ConsecutiveView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.consecutive };
  return (
    <g>
      <Label x={10} y={14} anchor="start" size={10} weight={600} tone="on">
        {copy.toB}
      </Label>
      <Row
        rc={UNEJECT}
        label={copy.unejectRow(true)}
        note={copy.unejectNote(true)}
        y={66}
        at={at}
        strip={strip}
        copy={copy}
      />
      <Row
        rc={CONSEC}
        label={copy.unejectRow(false)}
        note={copy.unejectNote(false)}
        y={154}
        at={at}
        strip={strip}
        copy={copy}
      />
      <Cursor strip={strip} at={at} ys={[66, 154]} />
      <Axis strip={strip} y={200} ticks={[strip.from, 0, strip.to]} />
    </g>
  );
}

/* ---------- Backoff: each ejection of a still broken b lasts longer ---------- */

function BackoffView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.backoff };
  const y = 112;
  const toB = towardB(CONSEC);
  const windows = ejections(CONSEC, B, strip.to).filter((window) => window.to <= at);
  return (
    <g>
      <Label x={10} y={14} anchor="start" size={10} weight={600} tone="on">
        {copy.backoffHeader}
      </Label>
      <Label x={30} y={y - 40} anchor="start" size={9}>
        {copy.toB}
      </Label>
      <Requests requests={toB} strip={strip} y={y} now={at} />
      <Ejections rc={CONSEC} host={B} strip={strip} y={y} now={at} />
      {windows.map((window) => (
        <Label
          key={window.from}
          x={(stripX(strip, window.from) + stripX(strip, window.to)) / 2}
          y={y - 16}
          size={9}
          mono
          tone="block"
        >
          {copy.backoffLength(seconds(window.to - window.from))}
        </Label>
      ))}
      {at >= 0 ? <Tick strip={strip} at={0} y={y} /> : null}
      <Cursor strip={strip} at={at} ys={[y]} />
      <Label x={30} y={y + 34} anchor="start" size={9} mono tone="block">
        {copy.ejections(ejectionsBy(CONSEC, B, at))}
      </Label>
      <Label x={326} y={y + 34} anchor="end" size={9} mono tone="fail">
        {copy.failed(failedBy(toB, at))}
      </Label>
      <Axis strip={strip} y={168} ticks={[0, 12_000, strip.to]} />
    </g>
  );
}

/* ---------- Percentage: a host that fails now and then ---------- */

function PercentageView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.percentage };
  return (
    <g>
      <Label x={10} y={14} anchor="start" size={10} weight={600} tone="on">
        {copy.partialHeader}
      </Label>
      <Row rc={PARTIAL} label={copy.partialRow(false)} y={66} at={at} strip={strip} copy={copy} />
      <Row rc={PERCENT} label={copy.partialRow(true)} y={154} at={at} strip={strip} copy={copy} />
      <Cursor strip={strip} at={at} ys={[66, 154]} />
      <Axis strip={strip} y={200} ticks={[strip.from, 0, strip.to]} />
    </g>
  );
}

/* ---------- Cap: max_ejection_percent ---------- */

function CapView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.cap };
  const rows = [
    { rc: CAP, shared: false, y: 70 },
    { rc: SHARED, shared: true, y: 156 },
  ];
  return (
    <g>
      {rows.map(({ rc, shared, y }) => {
        const requests = shared ? rc.requests : towardB(rc);
        const ejected = ejectedHostsAt(rc, at);
        return (
          <g key={rc.case}>
            <Label x={30} y={y - 40} anchor="start" size={9} weight={600} tone="on" mono>
              {copy.capRow(shared)}
            </Label>
            {HOSTS.map((host, index) => {
              const out = ejections(rc, index).some((w) => w.from <= at && at < w.to);
              const failing = at >= 0 && (shared || index === B);
              return (
                // A chip without a glyph: the host letter sits in the middle, not low as in Node.
                <g key={host}>
                  <Node
                    x={42 + index * 26}
                    y={y - 18}
                    w={20}
                    h={14}
                    radius={3}
                    role="service"
                    {...(out
                      ? { tone: "block" as const }
                      : failing
                        ? { tone: "fail" as const }
                        : {})}
                  />
                  <Label x={42 + index * 26} y={y - 18} size={8} weight={600} tone="on" mono>
                    {host}
                  </Label>
                </g>
              );
            })}
            <Label x={326} y={y - 14} anchor="end" size={9} mono tone="block">
              {copy.ejectedNow(ejected, HOSTS.length)}
            </Label>
            <Requests requests={requests} strip={strip} y={y + 6} now={at} />
            {at >= 0 ? <Tick strip={strip} at={0} y={y + 6} /> : null}
            <Label x={326} y={y + 28} anchor="end" size={9} mono tone="fail">
              {copy.failed(failedBy(requests, at))}
            </Label>
          </g>
        );
      })}
      <Cursor strip={strip} at={at} ys={[76, 162]} />
      <Axis strip={strip} y={204} ticks={[strip.from, 0, strip.to]} />
    </g>
  );
}
