import { COPY } from "@/entities/pattern/catalog/timeout/copy";
import { HEALTHY } from "@/entities/pattern/catalog/timeout/simulation";
import {
  FAULTS,
  lanePackets,
  perTryMs,
  requestRow,
  stepTones,
  type RequestView,
} from "@/entities/pattern/catalog/timeout/stage";
import { replayScene, type TimeoutScene as Scene } from "@/entities/pattern/catalog/timeout/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, LoopMark, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import { ClockGlyph, Deadline, TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const Y = 50;
const XS = [48, 176, 304] as const;
const W = 72;
const H = 46;
const TO_ENVOY: Point[] = [
  [XS[0] + W / 2 + 2, Y],
  [XS[1] - W / 2 - 3, Y],
];
const BACK_TO_CLIENT: Point[] = [
  [XS[1] - W / 2 - 3, Y],
  [XS[0] + W / 2 + 2, Y],
];
const TO_SERVICE: Point[] = [
  [XS[1] + W / 2 + 2, Y],
  [XS[2] - W / 2 - 3, Y],
];
const SCALE: TimeScale = { x: 20, w: 300, maxMs: 1200 };
const ROW_Y = 166;
const AXIS_Y = 186;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** What the followed request is doing now, or how it ended. */
function caption(copy: Copy, view: RequestView): string {
  const last = view.log.at(-1);
  if (!last) return "";
  if (view.status === 200) return copy.story.ok(last.number);
  if (view.status !== null) {
    if (last.end === "connect-timeout") return copy.story.failed["connect-failure"];
    if (last.end === "per-try-timeout") return copy.story.failed["per-try-timeout"];
    return copy.story.failed.timeout;
  }
  if (last.endedAt === null) {
    return last.connectedAt === null
      ? copy.story.connecting(last.number)
      : copy.story.waiting(last.number);
  }
  return last.end === "connect-timeout"
    ? copy.story.cut["connect-timeout"]
    : copy.story.cut["per-try-timeout"];
}

/**
 * One fixed run of the timeout model, looping like a card thumbnail with no controls: client,
 * Envoy and service on top, the client's workers under it, and one request followed on a time
 * axis with the route timeout marked. The caption names what that request is doing; the counts
 * appear once the run ends.
 */
export function TimeoutScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const { sim, featured } = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const faulty = sim.now >= scene.faultFromMs && FAULTS[scene.fault] !== HEALTHY;
  const tones = stepTones(sim);
  const { timeoutMs } = sim.params.config;
  const { workers } = sim.params;
  const busy = sim.busyWorkers;
  const row = featured ? requestRow(featured, sim.now, perTryMs(sim)) : null;
  const waited = featured ? (featured.endedAt ?? sim.now) - featured.startedAt : 0;
  const packets = lanePackets(sim);
  const { counters } = sim;
  const failures = [
    ["504", counters.timeout + counters["per-try-timeout"]],
    ["503", counters["connect-failure"]],
  ] as const;
  const outcome = [
    copy.story.outcome.success(counters.success),
    ...failures.filter(([, count]) => count > 0).map(([code, count]) => `${code} ${count}`),
    ...(counters.rejected > 0 ? [copy.story.outcome.rejected(counters.rejected)] : []),
    copy.story.outcome.retries(counters.retries),
  ].join(", ");
  const workerTone: Tone = busy >= workers ? "fail" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={TO_ENVOY} tone={busy > 0 ? "on" : "idle"} weight={1.4} />
      <Lane
        points={TO_SERVICE}
        tone={
          tones.reply === "block" || tones.connect === "block"
            ? "block"
            : tones.connect === "idle" && tones.reply === "idle"
              ? "idle"
              : "on"
        }
        weight={1.4}
      />
      {packets.map((packet) =>
        packet.lane === "reply" ? null : (
          <Packet
            key={packet.key}
            points={
              packet.lane === "request"
                ? TO_ENVOY
                : packet.lane === "connect"
                  ? TO_SERVICE
                  : BACK_TO_CLIENT
            }
            t={packet.t}
            tone={packet.tone}
            r={4}
            {...(packet.mark ? { mark: packet.mark } : {})}
          />
        ),
      )}
      <Node
        x={XS[0]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.client}
        fontSize={11}
      />
      <Node x={XS[1]} y={Y} w={W} h={H} radius={8} role="gate" label={copy.envoy} fontSize={11}>
        <ClockGlyph
          x={XS[1]}
          y={Y - 7}
          scale={0.7}
          share={timeoutMs > 0 ? Math.min(1, waited / timeoutMs) : 0}
          tone={tones.reply === "block" || tones.connect === "block" ? "block" : "on"}
        />
      </Node>
      <Node
        x={XS[2]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.8}
        label={copy.service}
        fontSize={11}
        tone={faulty ? "fail" : undefined}
      />
      <LoopMark x={XS[1] + W / 2 - 2} y={Y - H / 2 - 9} size={12} tone={tones.retry} />

      <Cells
        x={XS[0] - W / 2}
        y={Y + H / 2 + 12}
        w={W}
        h={9}
        slots={workers}
        tones={Array.from({ length: busy }, () => workerTone)}
      />
      <Label x={XS[0]} y={Y + H / 2 + 34} size={11} tone={workerTone === "fail" ? "fail" : "idle"}>
        {copy.story.workers(busy, workers)}
      </Label>
      {counters.rejected > 0 ? (
        <Label x={XS[0]} y={Y + H / 2 + 50} size={11} tone="fail">
          {copy.rejected(counters.rejected)}
        </Label>
      ) : null}
      <Label x={XS[2]} y={Y + H / 2 + 16} size={11} tone={faulty ? "fail" : "idle"}>
        {copy.serviceState[faulty ? scene.fault : "healthy"]}
      </Label>

      {timeoutMs > 0 ? (
        <Deadline
          scale={SCALE}
          at={timeoutMs}
          y1={ROW_Y - 24}
          y2={ROW_Y - 8}
          label={copy.routeTimeout(`${timeoutMs}ms`)}
          size={10}
          tone={featured?.log.at(-1)?.end === "timeout" ? "block" : "on"}
        />
      ) : (
        <Label x={SCALE.x + SCALE.w} y={ROW_Y - 24} anchor="end" size={10} mono>
          {copy.noRouteTimeout}
        </Label>
      )}
      {row && featured ? (
        <TimeRow
          scale={SCALE}
          y={ROW_Y}
          h={9}
          spans={row.spans}
          marks={row.marks}
          {...(featured.status === null ? {} : { end: String(featured.status) })}
          endTone={featured.status === 200 ? "on" : "fail"}
          endSize={11}
        />
      ) : null}
      <TimeAxis scale={SCALE} y={AXIS_Y} ticks={[0, 400, 800, 1200]} size={10} />

      {ended ? (
        <Label
          x={WIDTH - 10}
          y={226}
          anchor="end"
          size={12}
          weight={700}
          tone={counters.rejected > 0 ? "fail" : "on"}
        >
          {outcome}
        </Label>
      ) : featured ? (
        <Label x={WIDTH - 10} y={226} anchor="end" size={11} tone="on">
          {caption(copy, featured)}
        </Label>
      ) : null}
    </Diagram>
  );
}
