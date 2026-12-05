import { COPY } from "@/entities/pattern/catalog/dns-failover/copy";
import { RECORDED } from "@/entities/pattern/catalog/dns-failover/recordedRuns";
import {
  A,
  answerAt,
  B,
  caseOf,
  failedAfter,
  firstToB,
  isOk,
  outcomeOf,
  SCENE_CASE,
  SERVERS,
  type RecordedCase,
  type RecordedRequest,
  type SceneId,
} from "@/entities/pattern/catalog/dns-failover/simulation";
import {
  seconds,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/dns-failover/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, toneColor, type Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

/** Recorded windows (ms) and how much slower (or faster, below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  none: { from: -1_000, to: 8_000, slow: 0.6 },
  switch: { from: -1_000, to: 8_000, slow: 0.75 },
  ttl: { from: -1_000, to: 36_000, slow: 0.2 },
  pinned: { from: -1_000, to: 8_000, slow: 0.75 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded local DNS failover run replayed on a time strip. */
export function DnsFailoverScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "ttl" ? (
        <CompareView at={at} copy={copy} />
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
          tone={outcome === "moved-after-ttl" ? "on" : "fail"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Boxes and requests ---------- */

/** A component with its name on the first line and its state on the second. */
function Box({
  x,
  y,
  w,
  name,
  value,
  role,
  failed = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly value: string;
  readonly role: Role;
  readonly failed?: boolean;
}) {
  return (
    <g data-tone={failed ? "fail" : undefined}>
      <rect
        x={x}
        y={y}
        width={w}
        height={34}
        rx={7}
        fill={failed ? STATE.fail.soft : ROLE_FILL[role]}
        stroke={failed ? STATE.fail.strong : INK}
        strokeWidth={failed ? 1.8 : 1.2}
        strokeDasharray={failed ? "4 3" : undefined}
      />
      <Label x={x + w / 2} y={y + 11} size={10} weight={600} tone="on">
        {name}
      </Label>
      <Label x={x + w / 2} y={y + 24} size={9.5} mono tone={failed ? "fail" : "on"}>
        {value}
      </Label>
    </g>
  );
}

function Requests({
  requests,
  strip,
  y,
  gap,
  now,
  height = 5,
}: {
  readonly requests: readonly RecordedRequest[];
  readonly strip: Strip;
  /** Lane of server a; b's lane is `gap` below. */
  readonly y: number;
  readonly gap: number;
  readonly now: number;
  readonly height?: number;
}) {
  return (
    <g>
      {SERVERS.map((server, index) => (
        <line
          key={server}
          x1={strip.x}
          x2={strip.x + strip.w}
          y1={y + index * gap}
          y2={y + index * gap}
          stroke={GRID}
        />
      ))}
      {shownRequests(requests, strip, now).map((request) => {
        const x = stripX(strip, request[0]);
        const lane = y + Math.max(0, request[1]) * gap;
        return (
          <line
            key={request[0]}
            x1={x}
            x2={x}
            y1={lane - height}
            y2={lane + height}
            stroke={toneColor(isOk(request) ? "on" : "fail")}
            strokeWidth={1}
          />
        );
      })}
    </g>
  );
}

function Mark({
  strip,
  at,
  y1,
  y2,
  tone,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y1: number;
  readonly y2: number;
  readonly tone: "fail" | "probe";
}) {
  const x = stripX(strip, at);
  return <line x1={x} x2={x} y1={y1} y2={y2} stroke={toneColor(tone)} strokeWidth={1.6} />;
}

const failedBy = (rc: RecordedCase, now: number) =>
  failedAfter(rc).filter((request) => request[0] <= now).length;

/* ---------- One run: client, resolver, authoritative server, a and b ---------- */

const LANE_Y = 140;
const LANE_GAP = 20;

function RunView({
  scene,
  at,
  copy,
}: {
  readonly scene: Exclude<SceneId, "ttl">;
  readonly at: number;
  readonly copy: Copy;
}) {
  const id = SCENE_CASE[scene];
  const rc = caseOf(RECORDED, id);
  const strip: Strip = { x: 30, w: 300, ...WINDOWS[scene] };
  const killed = at >= 0;
  const switched = rc.switchAt !== null && at >= rc.switchAt;
  const moved = firstToB(rc);
  const onB = moved !== null && at >= moved;
  const answer = answerAt(rc, at);
  const last = rc.requests.filter((request) => request[0] <= at).at(-1);
  const target = last?.[1] === B ? B : A;
  const pinned = rc.client === "once";
  const caption = !killed
    ? copy.steps.steady
    : onB
      ? copy.steps.moved
      : switched
        ? pinned && answer?.server === B
          ? copy.steps.pinned
          : copy.steps.switched
        : rc.checker
          ? copy.steps.killed
          : at > 3_000
            ? copy.steps.noCheck
            : copy.steps.killed;
  const serverY = [24, 70] as const;
  return (
    <g>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[id]}
      </Label>
      <Label x={342} y={10} anchor="end" size={10} mono>
        {copy.clock(seconds(Math.max(0, at)))}
      </Label>
      <Box
        x={10}
        y={47}
        w={72}
        name={copy.client}
        value={pinned ? copy.pinnedAddress("a") : ""}
        role="client"
      />
      <Box
        x={112}
        y={24}
        w={110}
        name={copy.resolver}
        value={answer ? copy.cached(SERVERS[answer.server] ?? "-", answer.ttl) : "-"}
        role="cache"
      />
      <Box
        x={112}
        y={70}
        w={110}
        name={copy.auth}
        value={copy.record(switched ? "b" : "a")}
        role="store"
      />
      {SERVERS.map((server, index) => (
        <Box
          key={server}
          x={262}
          y={serverY[index] ?? 0}
          w={80}
          name={server}
          value={index === A && killed ? copy.down : copy.serving}
          role="service"
          failed={index === A && killed}
        />
      ))}
      <Lane
        points={[
          [82, 58],
          [112, 44],
        ]}
        tone={pinned ? "idle" : "on"}
        weight={1}
        dashed={pinned}
      />
      <Lane
        points={[
          [167, 58],
          [167, 70],
        ]}
        tone="on"
        weight={1}
      />
      <Lane
        points={[
          [82, 70],
          [100, 112],
          [244, 112],
          [262, (serverY[target] ?? 0) + 24],
        ]}
        tone={last && !isOk(last) && last[0] >= 0 ? "fail" : "on"}
        weight={1.2}
      />
      {SERVERS.map((server, index) => (
        <Label key={server} x={20} y={LANE_Y + index * LANE_GAP} size={10} weight={600} tone="on">
          {server}
        </Label>
      ))}
      <Requests requests={rc.requests} strip={strip} y={LANE_Y} gap={LANE_GAP} now={at} />
      {killed ? <Mark strip={strip} at={0} y1={LANE_Y - 9} y2={LANE_Y + 29} tone="fail" /> : null}
      {switched && rc.switchAt !== null ? (
        <g>
          <Mark strip={strip} at={rc.switchAt} y1={LANE_Y - 9} y2={LANE_Y + 29} tone="probe" />
          <Label
            x={stripX(strip, rc.switchAt) + 3}
            y={LANE_Y - 13}
            anchor="start"
            size={9}
            tone="probe"
          >
            {`${copy.switchMark} ${seconds(rc.switchAt)}`}
          </Label>
        </g>
      ) : null}
      <Label x={10} y={190} anchor="start" size={10} mono tone={killed ? "fail" : "idle"}>
        {copy.failed(failedBy(rc, at))}
      </Label>
      {onB && moved !== null ? (
        <Label x={342} y={190} anchor="end" size={10} mono tone="on">
          {copy.movedAt(seconds(moved))}
        </Label>
      ) : null}
      <Label x={10} y={214} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- TTL 5 s and TTL 30 s side by side ---------- */

const ROWS = [
  { id: "ttl-5", y: 62 },
  { id: "ttl-30", y: 136 },
] as const;

function CompareView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const strip: Strip = { x: 30, w: 300, ...WINDOWS.ttl };
  return (
    <g>
      <Label x={10} y={12} anchor="start" size={10} weight={600} tone="on">
        {copy.compareHeader}
      </Label>
      {ROWS.map((row) => {
        const rc = caseOf(RECORDED, row.id);
        const moved = firstToB(rc);
        return (
          <g key={row.id}>
            <Label x={10} y={row.y - 22} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.compareRow[row.id]}
            </Label>
            {SERVERS.map((server, index) => (
              <Label key={server} x={20} y={row.y + index * 14} size={9} tone="on">
                {server}
              </Label>
            ))}
            <Requests requests={rc.requests} strip={strip} y={row.y} gap={14} now={at} height={4} />
            {at >= 0 ? (
              <Mark strip={strip} at={0} y1={row.y - 8} y2={row.y + 22} tone="fail" />
            ) : null}
            {rc.switchAt !== null && at >= rc.switchAt ? (
              <Mark strip={strip} at={rc.switchAt} y1={row.y - 8} y2={row.y + 22} tone="probe" />
            ) : null}
            <Label x={10} y={row.y + 34} anchor="start" size={10} mono tone="fail">
              {copy.failed(failedBy(rc, at))}
            </Label>
            {moved !== null && at >= moved ? (
              <Label x={342} y={row.y + 34} anchor="end" size={10} mono tone="on">
                {copy.movedAt(seconds(moved))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
