import { COPY } from "@/entities/pattern/catalog/service-discovery/copy";
import { RECORDED } from "@/entities/pattern/catalog/service-discovery/recordedRuns";
import {
  B,
  C,
  caseOf,
  eventAt,
  failedAfter,
  isOk,
  listAt,
  outcomeOf,
  registryAt,
  SERVERS,
  type RecordedCase,
  type SceneId,
} from "@/entities/pattern/catalog/service-discovery/simulation";
import {
  seconds,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/service-discovery/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, toneColor, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

/** Recorded windows (ms) and how fast each scene plays them (scene ms per recorded ms). */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  static: { from: -1_000, to: 6_000, slow: 0.9 },
  dns: { from: -1_000, to: 4_000, slow: 1.2 },
  watch: { from: -1_000, to: 3_000, slow: 1.5 },
  crash: { from: -1_000, to: 3_000, slow: 1.5 },
  drain: { from: -1_000, to: 4_000, slow: 1.2 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

const names = (list: readonly number[]) => list.map((index) => SERVERS[index] ?? "?").join(",");

/** One chapter's scene: a recorded local service discovery run replayed on a time strip. */
export function ServiceDiscoveryScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  const rc = caseOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <RunView scene={scene} rc={rc} at={at} copy={copy} />
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "followed" || outcome === "no-errors" ? "on" : "fail"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

function Box({
  x,
  y,
  w,
  name,
  value,
  role,
  failed = false,
  faded = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly value: string;
  readonly role: Role;
  readonly failed?: boolean;
  readonly faded?: boolean;
}) {
  return (
    <g data-tone={failed ? "fail" : undefined} opacity={faded ? 0.45 : 1}>
      <rect
        x={x}
        y={y}
        width={w}
        height={32}
        rx={7}
        fill={failed ? STATE.fail.soft : ROLE_FILL[role]}
        stroke={failed ? STATE.fail.strong : INK}
        strokeWidth={failed ? 1.8 : 1.2}
        strokeDasharray={failed || faded ? "4 3" : undefined}
      />
      <Label x={x + w / 2} y={y + 10} size={10} weight={600} tone="on">
        {name}
      </Label>
      <Label x={x + w / 2} y={y + 23} size={9.5} mono tone={failed ? "fail" : "on"}>
        {value}
      </Label>
    </g>
  );
}

const SERVER_Y = [22, 60, 98] as const;
const LANE_Y = 148;
const LANE_GAP = 16;

/** What happened to server `index` by `at`. */
function serverState(rc: RecordedCase, index: number, at: number) {
  const killed = index === B && (eventAt(rc, "kill b") ?? Infinity) <= at;
  const registered = index !== C || (eventAt(rc, "register c") ?? Infinity) <= at;
  return { killed, registered };
}

function RunView({
  scene,
  rc,
  at,
  copy,
}: {
  readonly scene: SceneId;
  readonly rc: RecordedCase;
  readonly at: number;
  readonly copy: Copy;
}) {
  const strip: Strip = { x: 34, w: 306, ...WINDOWS[scene] };
  const list = listAt(rc, at);
  const registry = registryAt(rc, at);
  const resolver = rc.resolver.filter((item) => item[0] <= at).at(-1);
  const failed = failedAfter(rc).filter((request) => request[0] <= at).length;
  const servedC = rc.requests.filter(
    (request) => request[0] >= 0 && request[0] <= at && request[1] === C && isOk(request),
  ).length;
  const caption = captionOf(scene, rc, at, copy);
  return (
    <g>
      <Label x={10} y={8} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      <Label x={342} y={8} anchor="end" size={10} mono>
        {copy.clock(seconds(Math.max(0, at)))}
      </Label>
      <Box x={10} y={60} w={86} name={copy.client} value={copy.list(names(list))} role="client" />
      <Box
        x={124}
        y={22}
        w={104}
        name={copy.registry}
        value={`web ${names(registry) || "-"}`}
        role="store"
        faded={scene === "static"}
      />
      {scene === "dns" ? (
        <Box
          x={124}
          y={98}
          w={104}
          name={copy.resolver}
          value={resolver ? `${names(resolver[1])}, ${resolver[2]}s` : "-"}
          role="cache"
        />
      ) : null}
      {scene !== "static" ? (
        <Lane
          points={
            scene === "dns"
              ? [
                  [176, 54],
                  [176, 98],
                ]
              : [
                  [124, 44],
                  [96, 66],
                ]
          }
          tone="idle"
          weight={1}
          dashed
        />
      ) : null}
      {SERVERS.map((server, index) => {
        const { killed, registered } = serverState(rc, index, at);
        const y = SERVER_Y[index] ?? 0;
        const listed = list.includes(index);
        return (
          <g key={server}>
            {listed ? (
              <Lane
                points={[
                  [96, 76],
                  [244, 76],
                  [262, y + 16],
                ]}
                tone={killed ? "fail" : "on"}
                weight={1}
              />
            ) : null}
            <Box
              x={262}
              y={y}
              w={80}
              name={server}
              value={killed ? copy.down : registered ? copy.serving : copy.waiting}
              role="service"
              failed={killed}
              faded={!registered}
            />
          </g>
        );
      })}
      {SERVERS.map((server, index) => (
        <g key={server}>
          <Label x={20} y={LANE_Y + index * LANE_GAP} size={10} weight={600} tone="on">
            {server}
          </Label>
          <line
            x1={strip.x}
            x2={strip.x + strip.w}
            y1={LANE_Y + index * LANE_GAP}
            y2={LANE_Y + index * LANE_GAP}
            stroke={GRID}
          />
        </g>
      ))}
      {shownRequests(rc.requests, strip, at).map((request) => {
        const x = stripX(strip, request[0]);
        const lane = LANE_Y + Math.max(0, request[1]) * LANE_GAP;
        return (
          <line
            key={request[0]}
            x1={x}
            x2={x}
            y1={lane - 5}
            y2={lane + 5}
            stroke={toneColor(isOk(request) ? "on" : "fail")}
            strokeWidth={1}
          />
        );
      })}
      {rc.events
        .filter((event) => event[0] <= at)
        .map((event) => (
          <line
            key={event[1]}
            x1={stripX(strip, event[0])}
            x2={stripX(strip, event[0])}
            y1={LANE_Y - 10}
            y2={LANE_Y + 2 * LANE_GAP + 10}
            stroke={toneColor(event[1] === "kill b" ? "fail" : "probe")}
            strokeWidth={1.4}
          />
        ))}
      <Label x={10} y={198} anchor="start" size={10} mono tone={failed > 0 ? "fail" : "idle"}>
        {copy.failed(failed)}
      </Label>
      <Label x={342} y={198} anchor="end" size={10} mono tone="on">
        {copy.served(servedC)}
      </Label>
      <Label x={10} y={218} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

function captionOf(scene: SceneId, rc: RecordedCase, at: number, copy: Copy): string {
  if (at < 0) return copy.steps.steady;
  const listed = listAt(rc, at).includes(B);
  switch (scene) {
    case "static":
      return copy.steps.static;
    case "dns":
      return listed ? copy.steps.dnsCached : copy.steps.dnsMoved;
    case "watch":
      return copy.steps.watchMoved;
    case "crash":
      return listed ? copy.steps.crashed : copy.steps.crashMoved;
    case "drain":
      return at < (eventAt(rc, "kill b") ?? Infinity) ? copy.steps.drained : copy.steps.drainKilled;
  }
}
