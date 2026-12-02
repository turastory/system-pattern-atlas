import { COPY } from "@/entities/pattern/catalog/retry/copy";
import {
  lanePackets,
  requestRow,
  stepTones,
  type RequestView,
} from "@/entities/pattern/catalog/retry/stage";
import { replayScene, type RetryScene as Scene } from "@/entities/pattern/catalog/retry/story";
import { useLocale } from "@/shared/i18n/locale";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  LoopMark,
  Node,
  Packet,
  type SwitchState,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PAPER, type Tone } from "@/shared/sim/palette";
import { Deadline, TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const Y = 50;
const XS = [48, 176, 304] as const;
const W = 72;
const H = 46;
const TO_RETRY: Point[] = [
  [XS[0] + W / 2 + 2, Y],
  [XS[1] - W / 2 - 3, Y],
];
const BACK_TO_CALLER: Point[] = [
  [XS[1] - W / 2 - 3, Y],
  [XS[0] + W / 2 + 2, Y],
];
const TO_SERVICE: Point[] = [
  [XS[1] + W / 2 + 2, Y - 6],
  [XS[2] - W / 2 - 3, Y - 6],
];
const FROM_SERVICE: Point[] = [
  [XS[2] - W / 2 - 2, Y + 6],
  [XS[1] + W / 2 + 3, Y + 6],
];
const BREAKER_X = (XS[1] + XS[2]) / 2;
const SCALE: TimeScale = { x: 20, w: 300, maxMs: 1200 };
const ROW_Y = 166;
const AXIS_Y = 186;

const BREAKER_SWITCH: Record<string, SwitchState> = {
  CLOSED: "closed",
  OPEN: "open",
  HALF_OPEN: "half",
};

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** What the followed request is doing now, or how it ended. */
function caption(copy: Copy, view: RequestView): string {
  const last = view.attempts.at(-1);
  if (!last) return "";
  if (view.result === "success") {
    return view.duplicate ? copy.story.duplicate : copy.story.ok(last.number);
  }
  if (view.result) return copy.story.stopped[view.result];
  return last.end === null ? copy.story.sending(last.number) : copy.story.waiting(last.number + 1);
}

/**
 * One fixed run of the retry model, looping like a card thumbnail with no controls: caller,
 * Retry and service on top (with the circuit breaker on the attempt lane when the run has one),
 * and one request followed on a time axis with the whole-call timeout marked. The caption names
 * what that request is doing; the counts appear once the run ends.
 */
export function RetryScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const { sim, featured } = replayScene(scene, time);
  const ended = time >= scene.runMs;
  const faulty = sim.now >= scene.faultFromMs;
  const tones = stepTones(sim);
  const breakerState = sim.breaker?.getState() ?? null;
  const packets = lanePackets(sim);
  const row = featured ? requestRow(featured, sim.now, sim.params.perTryTimeoutMs) : null;
  const { counters } = sim;
  const perRequest = counters.requests === 0 ? 0 : counters.attempts / counters.requests;
  const failedShare = counters.requests === 0 ? 0 : counters.failed / counters.requests;
  const outcome = [
    copy.story.outcome(counters.success, counters.requests, perRequest.toFixed(1)),
    ...(counters.duplicates > 0 ? [copy.story.duplicates(counters.duplicates)] : []),
    ...(counters.rejectedByBreaker > 0
      ? [copy.story.breakerRejected(counters.rejectedByBreaker)]
      : []),
  ].join(", ");
  const breakerTone: Tone =
    breakerState === "OPEN" ? "block" : breakerState === "HALF_OPEN" ? "probe" : "on";
  const { timeoutMs } = sim.params.config;
  const rowFailed = featured?.result != null && featured.result !== "success";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={TO_RETRY} tone={sim.inFlight.length > 0 ? "on" : "idle"} weight={1.4} />
      <Lane points={TO_SERVICE} tone={tones.attempt} weight={1.4} />
      <Lane points={FROM_SERVICE} tone={tones.reply} weight={1.4} />
      {breakerState ? (
        <g>
          <rect x={BREAKER_X - 14} y={Y - 13} width={28} height={26} fill={PAPER} />
          <Glyph
            kind="breaker"
            x={BREAKER_X}
            y={Y}
            scale={0.5}
            state={BREAKER_SWITCH[breakerState] ?? "closed"}
            tone={breakerTone}
          />
          <Label x={BREAKER_X} y={Y - 24} size={10} weight={600} tone={breakerTone} mono>
            {breakerState}
          </Label>
        </g>
      ) : null}
      {packets.map((packet) => (
        <Packet
          key={packet.key}
          points={
            packet.lane === "request"
              ? TO_RETRY
              : packet.lane === "attempt"
                ? TO_SERVICE
                : packet.lane === "reply"
                  ? FROM_SERVICE
                  : BACK_TO_CALLER
          }
          t={packet.t}
          tone={packet.tone}
          r={4}
          {...(packet.mark ? { mark: packet.mark } : {})}
        />
      ))}
      <Node
        x={XS[0]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.caller}
        fontSize={11}
      />
      <Node x={XS[1]} y={Y} w={W} h={H} radius={8} role="gate" label={copy.retry} fontSize={11}>
        <LoopMark x={XS[1]} y={Y - 7} size={15} tone={tones.retry === "idle" ? "on" : "probe"} />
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

      <Label x={XS[0]} y={Y + H / 2 + 16} size={11} tone={failedShare > 0.2 ? "fail" : "idle"}>
        {copy.story.succeeded(`${Math.round((1 - failedShare) * 100)}%`)}
      </Label>
      <Label x={XS[1]} y={Y + H / 2 + 16} size={11} tone={perRequest > 1.05 ? "block" : "idle"}>
        {copy.story.perRequest(perRequest.toFixed(1))}
      </Label>
      <Label x={XS[2]} y={Y + H / 2 + 16} size={11} tone={faulty ? "fail" : "idle"}>
        {faulty
          ? scene.fault.timeoutRate > 0
            ? copy.story.slow(Math.round(scene.fault.timeoutRate * 100))
            : copy.story.unavailable(Math.round(scene.fault.unavailableRate * 100))
          : copy.serviceState.healthy}
      </Label>

      {timeoutMs > 0 ? (
        <Deadline
          scale={SCALE}
          at={timeoutMs}
          y1={ROW_Y - 24}
          y2={ROW_Y - 8}
          label={copy.totalTimeout(`${timeoutMs}ms`)}
          size={10}
          tone={featured?.result === "budget-exhausted" ? "block" : "on"}
        />
      ) : null}
      {featured && sim.params.postShare > 0 ? (
        <Label x={SCALE.x} y={ROW_Y - 20} anchor="start" size={10} mono>
          {featured.method}
        </Label>
      ) : null}
      {row && featured ? (
        <TimeRow
          scale={SCALE}
          y={ROW_Y}
          h={9}
          spans={row.spans}
          marks={row.marks}
          {...(featured.endedAt === null
            ? {}
            : {
                end:
                  rowFailed && featured.result
                    ? copy.stop[featured.result]
                    : featured.duplicate
                      ? copy.duplicate
                      : "200",
              })}
          endTone={rowFailed || featured.duplicate ? "fail" : "on"}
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
          tone={failedShare > 0.2 || counters.duplicates > 0 ? "fail" : "on"}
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
