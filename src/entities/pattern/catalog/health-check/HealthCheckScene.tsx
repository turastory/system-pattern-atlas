import { COPY } from "@/entities/pattern/catalog/health-check/copy";
import { RECORDED } from "@/entities/pattern/catalog/health-check/recordedRuns";
import {
  after,
  B,
  caseOf,
  HOSTS,
  isOk,
  modelTransitions,
  outcomeOf,
  probeResults,
  removals,
  removedAt,
  type RecordedCase,
  type RecordedRequest,
  type SceneId,
} from "@/entities/pattern/catalog/health-check/simulation";
import {
  seconds,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/health-check/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

const CRASH = caseOf(RECORDED, "crash-3");
const FLAP_1 = caseOf(RECORDED, "flap-1");
const FLAP_3 = caseOf(RECORDED, "flap-3");
const SHALLOW = caseOf(RECORDED, "local-shallow");
const DEEP = caseOf(RECORDED, "local-deep");
const CLOSED = caseOf(RECORDED, "shared-closed");
const OPEN = caseOf(RECORDED, "shared-open");

/** Recorded windows (ms) and how much slower (or faster, below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  crash: { from: -1_000, to: 4_000, slow: 1.4 },
  threshold: { from: 0, to: 26_000, slow: 0.25 },
  deep: { from: -1_000, to: 8_000, slow: 0.8 },
  panic: { from: -1_000, to: 8_000, slow: 0.8 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded Envoy run replayed on a time strip. */
export function HealthCheckScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "crash" ? (
        <CrashView at={at} copy={copy} />
      ) : scene === "threshold" ? (
        <ThresholdView at={at} copy={copy} />
      ) : scene === "deep" ? (
        <DeepView at={at} copy={copy} />
      ) : (
        <PanicView at={at} copy={copy} />
      )}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "removed" || outcome === "flapping" ? "fail" : "on"}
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
            key={`${request[0]}-${request[1]}-${request[2]}`}
            x1={x}
            x2={x}
            y1={y - 5}
            y2={y + 5}
            stroke={toneColor(isOk(request) ? "on" : "fail")}
            strokeWidth={1.2}
          />
        );
      })}
    </g>
  );
}

function Tick({
  strip,
  at,
  y,
  tone,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y: number;
  readonly tone: "fail" | "block" | "on";
}) {
  const x = stripX(strip, at);
  return <line x1={x} x2={x} y1={y - 10} y2={y + 10} stroke={toneColor(tone)} strokeWidth={1.8} />;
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
        <line key={y} x1={x} x2={x} y1={y - 10} y2={y + 10} stroke={FAINT} strokeWidth={0.8} />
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

const sentBy = (rc: RecordedCase, now: number, test: (request: RecordedRequest) => boolean) =>
  rc.requests.filter((request) => request[0] >= 0 && request[0] <= now && test(request)).length;

/* ---------- Crash: three failed probes before b is out ---------- */

const ENVOY = { x: 66, y: 84 } as const;
const HOST_Y = [44, 84, 124] as const;
const HOST_X = 278;
/** Requests bound for b: the ones b answered and the 503s Envoy answered for it once b died. */
const towardB = (request: RecordedRequest) => request[1] === B || request[1] === -1;

function CrashView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.crash };
  const killed = at >= 0;
  const out = removedAt(CRASH, B);
  const removed = out !== null && at >= out;
  const probeFails = probeResults(CRASH, B).filter(
    (probe) => probe.at >= 0 && probe.at <= at && probe.result.kind !== "status",
  ).length;
  const caption = removed
    ? copy.crashSteps.removed
    : killed
      ? copy.crashSteps.killed
      : copy.crashSteps.steady;
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup(CRASH.path, CRASH.unhealthyThreshold, CRASH.healthyThreshold)}
      </Label>
      {HOSTS.map((host, index) => {
        const isB = index === B;
        const y = HOST_Y[index] ?? 0;
        return (
          <g key={host}>
            <Lane
              points={[
                [ENVOY.x + 36, ENVOY.y],
                [HOST_X - 30, y],
              ]}
              tone={isB && removed ? "idle" : isB && killed ? "fail" : "on"}
              weight={1.3}
              dashed={isB && removed}
            />
            <Node
              x={HOST_X}
              y={y}
              w={56}
              h={26}
              radius={5}
              role="service"
              label={host}
              fontSize={11}
              {...(isB && killed ? { tone: removed ? ("block" as const) : ("fail" as const) } : {})}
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
      <Label x={ENVOY.x} y={ENVOY.y + 30} size={10} mono tone={killed ? "fail" : "idle"}>
        {copy.failed(sentBy(CRASH, at, (request) => !isOk(request)))}
      </Label>
      {killed ? (
        <Label x={HOST_X} y={150} size={9} mono tone={removed ? "block" : "fail"}>
          {copy.probeFails(
            Math.min(probeFails, CRASH.unhealthyThreshold),
            CRASH.unhealthyThreshold,
          )}
        </Label>
      ) : null}
      <Label x={30} y={170} anchor="start" size={9}>
        {copy.toB}
      </Label>
      <Requests requests={CRASH.requests.filter(towardB)} strip={strip} y={186} now={at} />
      {killed ? <Tick strip={strip} at={0} y={186} tone="fail" /> : null}
      {removed && out !== null ? (
        <>
          <Tick strip={strip} at={out} y={186} tone="block" />
          <Label x={stripX(strip, out) + 4} y={170} anchor="start" size={9} mono tone="block">
            {copy.removedAt(seconds(out))}
          </Label>
        </>
      ) : null}
      <Cursor strip={strip} at={at} ys={[186]} />
      <Axis strip={strip} y={204} ticks={[strip.from, 0, strip.to]} />
      <Label x={10} y={222} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- Threshold: removing on one failure flaps ---------- */

function ThresholdView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.threshold };
  const rows = [
    { rc: FLAP_1, y: 92 },
    { rc: FLAP_3, y: 166 },
  ];
  const slow = probeResults(FLAP_1, B).filter(
    (probe) => probe.at >= 0 && probe.result.kind === "timeout",
  );
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.flapHeader}
      </Label>
      <line x1={12} x2={12} y1={30} y2={40} stroke={toneColor("fail")} strokeWidth={1.6} />
      <Label x={18} y={35} anchor="start" size={9}>
        {copy.flapLegend}
      </Label>
      {rows.map(({ rc, y }) => {
        const changes = modelTransitions(rc, B);
        const shownRemovals = changes.filter((change) => !change.healthy && change.at <= at).length;
        const segments: { from: number; to: number; healthy: boolean }[] = [];
        let from = 0;
        let healthy = true;
        for (const change of rc.flags.filter((flag) => flag[1] === B && flag[0] >= 0)) {
          segments.push({ from, to: change[0], healthy });
          from = change[0];
          healthy = change[2] === 1;
        }
        segments.push({ from, to: strip.to, healthy });
        return (
          <g key={rc.case}>
            <Label x={30} y={y - 24} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.thresholdRow(rc.unhealthyThreshold, rc.healthyThreshold)}
            </Label>
            <Label
              x={326}
              y={y - 24}
              anchor="end"
              size={9}
              mono
              tone={removals(rc, B) > 0 ? "fail" : "on"}
            >
              {copy.removals(shownRemovals)}
            </Label>
            {segments
              .filter((segment) => segment.from <= at)
              .map((segment) => (
                <rect
                  key={segment.from}
                  x={stripX(strip, segment.from)}
                  y={y - 5}
                  width={Math.max(
                    0.5,
                    stripX(strip, Math.min(segment.to, at)) - stripX(strip, segment.from),
                  )}
                  height={10}
                  fill={toneColor(segment.healthy ? "on" : "block")}
                  opacity={segment.healthy ? 0.35 : 0.9}
                />
              ))}
            {slow
              .filter((probe) => probe.at <= at)
              .map((probe) => (
                <line
                  key={probe.at}
                  x1={stripX(strip, probe.at)}
                  x2={stripX(strip, probe.at)}
                  y1={y - 14}
                  y2={y - 7}
                  stroke={toneColor("fail")}
                  strokeWidth={1.4}
                />
              ))}
            <Label x={326} y={y + 20} anchor="end" size={9} mono>
              {copy.served(sentBy(rc, at, (request) => request[1] === B))}
            </Label>
          </g>
        );
      })}
      <Cursor strip={strip} at={at} ys={[92, 166]} />
      <Axis strip={strip} y={200} ticks={[0, 13_000, 26_000]} />
    </g>
  );
}

/* ---------- Deep: the check that sees b's broken dependency ---------- */

function DeepView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 296, ...WINDOWS.deep };
  const rows = [
    { rc: SHALLOW, y: 80 },
    { rc: DEEP, y: 154 },
  ];
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.deepHeader}
      </Label>
      {rows.map(({ rc, y }) => {
        const out = removedAt(rc, B);
        return (
          <g key={rc.case}>
            <Label x={30} y={y - 24} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.setup(rc.path, rc.unhealthyThreshold, rc.healthyThreshold)}
            </Label>
            <Label x={326} y={y - 24} anchor="end" size={9} mono tone="fail">
              {copy.failed(sentBy(rc, at, (request) => !isOk(request)))}
            </Label>
            <Requests
              requests={rc.requests.filter((request) => request[1] === B)}
              strip={strip}
              y={y}
              now={at}
            />
            {at >= 0 ? <Tick strip={strip} at={0} y={y} tone="fail" /> : null}
            {out !== null && at >= out ? (
              <>
                <Tick strip={strip} at={out} y={y} tone="block" />
                <Label
                  x={stripX(strip, out) + 4}
                  y={y + 20}
                  anchor="start"
                  size={9}
                  mono
                  tone="block"
                >
                  {copy.removedAt(seconds(out))}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      <Cursor strip={strip} at={at} ys={[80, 154]} />
      <Axis strip={strip} y={192} ticks={[strip.from, 0, strip.to]} />
      <Label x={10} y={214} anchor="start" size={11} weight={600} tone="on">
        {at >= 0 ? copy.deepSteps.broken : copy.deepSteps.before}
      </Label>
    </g>
  );
}

/* ---------- Panic: every host fails its deep check ---------- */

function PanicView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 44, w: 282, ...WINDOWS.panic };
  const rows = [
    { rc: CLOSED, y: 76 },
    { rc: OPEN, y: 156 },
  ];
  return (
    <g>
      <Label x={10} y={16} anchor="start" size={10} weight={600} tone="on">
        {copy.panicHeader}
      </Label>
      {rows.map(({ rc, y }) => {
        const outAll = Math.max(...HOSTS.map((_, host) => removedAt(rc, host) ?? Infinity));
        const reads = after(rc).filter((request) => request[2] === 0);
        const readsOk = sentBy(rc, at, (request) => request[2] === 0 && isOk(request));
        const readsSent = sentBy(rc, at, (request) => request[2] === 0);
        return (
          <g key={rc.case}>
            <Label x={10} y={y - 28} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.panicRow(rc.panicThreshold)}
            </Label>
            <Label
              x={326}
              y={y - 28}
              anchor="end"
              size={9}
              mono
              tone={readsOk < readsSent ? "fail" : "on"}
            >
              {copy.readsOk(readsOk, at >= strip.to ? reads.length : readsSent)}
            </Label>
            <Label x={40} y={y - 8} anchor="end" size={8}>
              {copy.read}
            </Label>
            <Label x={40} y={y + 10} anchor="end" size={8}>
              {copy.write}
            </Label>
            <Requests
              requests={rc.requests.filter((request) => request[2] === 0)}
              strip={strip}
              y={y - 8}
              now={at}
            />
            <Requests
              requests={rc.requests.filter((request) => request[2] === 1)}
              strip={strip}
              y={y + 10}
              now={at}
            />
            {at >= 0 ? <Tick strip={strip} at={0} y={y + 1} tone="fail" /> : null}
            {Number.isFinite(outAll) && at >= outAll ? (
              <>
                <Tick strip={strip} at={outAll} y={y + 1} tone="block" />
                <Label
                  x={stripX(strip, outAll) + 4}
                  y={y + 26}
                  anchor="start"
                  size={9}
                  mono
                  tone="block"
                >
                  {`${copy.allRemoved} ${seconds(outAll)}`}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      <Cursor strip={strip} at={at} ys={[77, 157]} />
      <Axis strip={strip} y={196} ticks={[strip.from, 0, strip.to]} />
    </g>
  );
}
