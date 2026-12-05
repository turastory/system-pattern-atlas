import { COPY } from "@/entities/pattern/catalog/virtual-ip-failover/copy";
import { RECORDED } from "@/entities/pattern/catalog/virtual-ip-failover/recordedRuns";
import {
  answeredBy,
  arpTarget,
  caseOf,
  failedAfter,
  firstAnsweredBy,
  holdsVip,
  isOk,
  LB1,
  LB2,
  NODES,
  outcomeOf,
  PRIORITY,
  stateAt,
  stateChangeAt,
  twoMacProbes,
  type CaseId,
  type RecordedCase,
  type RecordedRequest,
  type SceneId,
} from "@/entities/pattern/catalog/virtual-ip-failover/simulation";
import {
  seconds,
  shownRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/virtual-ip-failover/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

/** Recorded windows (ms) and how much slower (or faster, below 1) each scene plays them. */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  down: { from: -1_000, to: 5_000, slow: 1 },
  advert: { from: -1_000, to: 8_000, slow: 0.6 },
  track: { from: -1_000, to: 8_000, slow: 0.6 },
  split: { from: -1_000, to: 11_000, slow: 0.55 },
};

const SCENE_CASE = { down: "down-1", split: "split" } as const satisfies Partial<
  Record<SceneId, CaseId>
>;
const COMPARE = {
  advert: ["down-1", "down-0.1"],
  track: ["web-untracked", "web-tracked"],
} as const satisfies Partial<Record<SceneId, readonly [CaseId, CaseId]>>;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded local keepalived run replayed on a time strip. */
export function VirtualIpFailoverScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = window.from + Math.min(time, length) / window.slow;
  const outcome = outcomeOf(RECORDED, scene);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "advert" || scene === "track" ? (
        <CompareView scene={scene} at={at} copy={copy} />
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
          tone={outcome === "two-masters" ? "block" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Boxes and requests ---------- */

function Box({
  x,
  y,
  w,
  name,
  value,
  failed = false,
  role,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly value: string;
  readonly failed?: boolean;
  readonly role: "client" | "gate";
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

/** The virtual IP badge on the node that holds it; amber when two nodes hold it at once. */
function VipBadge({
  x,
  y,
  shared,
}: {
  readonly x: number;
  readonly y: number;
  readonly shared: boolean;
}) {
  const tone = shared ? "block" : "probe";
  return (
    <g data-tone={tone}>
      <rect
        x={x}
        y={y}
        width={30}
        height={16}
        rx={8}
        fill={STATE[tone].soft}
        stroke={STATE[tone].strong}
      />
      <Label x={x + 15} y={y + 8} size={8.5} weight={700} tone={tone}>
        VIP
      </Label>
    </g>
  );
}

/** Failed requests sit on lb1's lane: the client still sends them to lb1's MAC or its refusal. */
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
  readonly y: number;
  readonly gap: number;
  readonly now: number;
  readonly height?: number;
}) {
  return (
    <g>
      {NODES.map((node, index) => (
        <line
          key={node}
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
  readonly tone: "fail" | "probe" | "block";
}) {
  const x = stripX(strip, at);
  return <line x1={x} x2={x} y1={y1} y2={y2} stroke={toneColor(tone)} strokeWidth={1.6} />;
}

const failedBy = (rc: RecordedCase, now: number) =>
  failedAfter(rc).filter((request) => request[0] <= now).length;

/* ---------- One run: client, lb1 and lb2 ---------- */

const NODE_X = 222;
const NODE_Y = [24, 88] as const;
const LANE_Y = 148;
const LANE_GAP = 20;

function RunView({
  scene,
  at,
  copy,
}: {
  readonly scene: keyof typeof SCENE_CASE;
  readonly at: number;
  readonly copy: Copy;
}) {
  const id = SCENE_CASE[scene];
  const rc = caseOf(RECORDED, id);
  const strip: Strip = { x: 34, w: 296, ...WINDOWS[scene] };
  const faulted = at >= 0;
  const split = rc.fault === "block-vrrp";
  const healed = rc.heal !== null && at >= rc.heal;
  const holds = NODES.map((_, node) => holdsVip(rc, node, at));
  const shared = holds.every(Boolean);
  const target = arpTarget(rc, at);
  const last = rc.requests.filter((request) => request[0] <= at).at(-1);
  const lb2At = firstAnsweredBy(rc, LB2);
  const lb2Master = stateChangeAt(rc, LB2, "MASTER");
  const caption = !faulted
    ? copy.steps.steady
    : split
      ? healed && stateAt(rc, LB2, at) === "BACKUP"
        ? copy.steps.healed
        : lb2Master !== null && at >= lb2Master
          ? copy.steps.split
          : copy.steps.waiting
      : lb2At !== null && at >= lb2At
        ? copy.steps.takenOver
        : copy.steps.waiting;
  const probesSoFar = twoMacProbes(rc).filter((row) => row[0] <= at).length;
  return (
    <g>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[id]}
      </Label>
      <Label x={342} y={10} anchor="end" size={10} mono>
        {copy.clock(seconds(Math.max(0, at)))}
      </Label>
      <Box x={10} y={56} w={84} name={copy.client} value="10.78.0.100" role="client" />
      {NODES.map((node, index) => {
        const down = index === LB1 && faulted && rc.fault === "link-down";
        return (
          <g key={node}>
            <Box
              x={NODE_X}
              y={NODE_Y[index] ?? 0}
              w={120}
              name={copy.node(node, PRIORITY[index] ?? 0)}
              value={down ? copy.linkDown : stateAt(rc, index, at)}
              failed={down}
              role="gate"
            />
            {holds[index] ? (
              <VipBadge x={NODE_X - 36} y={(NODE_Y[index] ?? 0) - 3} shared={shared} />
            ) : null}
          </g>
        );
      })}
      <line
        x1={NODE_X + 60}
        x2={NODE_X + 60}
        y1={NODE_Y[0] + 34}
        y2={NODE_Y[1]}
        stroke={split && faulted && !healed ? toneColor("fail") : GRID}
        strokeWidth={1.4}
        strokeDasharray={split && faulted && !healed ? "3 3" : undefined}
      />
      <Label
        x={NODE_X + 54}
        y={NODE_Y[0] + 49}
        anchor="end"
        size={9}
        tone={split && faulted && !healed ? "fail" : "idle"}
      >
        {split && faulted && !healed ? copy.blocked : copy.adverts}
      </Label>
      {target >= 0 ? (
        <Lane
          points={[
            [94, 73],
            [150, 73],
            [176, (NODE_Y[target] ?? 0) + 17],
            [NODE_X, (NODE_Y[target] ?? 0) + 17],
          ]}
          tone={last && !isOk(last) && last[0] >= 0 ? "fail" : "on"}
          weight={1.2}
        />
      ) : null}
      {NODES.map((node, index) => (
        <Label key={node} x={18} y={LANE_Y + index * LANE_GAP} size={9.5} weight={600} tone="on">
          {node}
        </Label>
      ))}
      <Requests requests={rc.requests} strip={strip} y={LANE_Y} gap={LANE_GAP} now={at} />
      {faulted ? <Mark strip={strip} at={0} y1={LANE_Y - 9} y2={LANE_Y + 29} tone="fail" /> : null}
      {rc.heal !== null && healed ? (
        <Mark strip={strip} at={rc.heal} y1={LANE_Y - 9} y2={LANE_Y + 29} tone="probe" />
      ) : null}
      {split ? (
        <Label
          x={10}
          y={194}
          anchor="start"
          size={10}
          mono
          tone={probesSoFar > 0 ? "block" : "idle"}
        >
          {copy.twoMacs(probesSoFar)}
        </Label>
      ) : (
        <Label x={10} y={194} anchor="start" size={10} mono tone={faulted ? "fail" : "idle"}>
          {copy.failed(failedBy(rc, at))}
        </Label>
      )}
      {split ? (
        <Label x={342} y={194} anchor="end" size={10} mono tone="on">
          {copy.toLb2(answeredBy(rc, LB2, Math.min(at, rc.heal ?? at)))}
        </Label>
      ) : lb2At !== null && at >= lb2At ? (
        <Label x={342} y={194} anchor="end" size={10} mono tone="on">
          {copy.answeredAt(seconds(lb2At))}
        </Label>
      ) : null}
      <Label x={10} y={216} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
    </g>
  );
}

/* ---------- Two cases side by side ---------- */

const ROW_Y = [62, 142] as const;

function CompareView({
  scene,
  at,
  copy,
}: {
  readonly scene: keyof typeof COMPARE;
  readonly at: number;
  readonly copy: Copy;
}) {
  const strip: Strip = { x: 34, w: 296, ...WINDOWS[scene] };
  const names: Record<string, string> = copy.compare[scene];
  return (
    <g>
      <Label x={10} y={12} anchor="start" size={10} weight={600} tone="on">
        {copy.compare.header}
      </Label>
      {COMPARE[scene].map((id, row) => {
        const rc = caseOf(RECORDED, id);
        const y = ROW_Y[row] ?? 0;
        const lb2At = firstAnsweredBy(rc, LB2);
        return (
          <g key={id}>
            <Label x={10} y={y - 22} anchor="start" size={10} weight={600} tone="on" mono>
              {names[id] ?? id}
            </Label>
            {NODES.map((node, index) => (
              <Label key={node} x={18} y={y + index * 14} size={8.5} tone="on">
                {node}
              </Label>
            ))}
            <Requests requests={rc.requests} strip={strip} y={y} gap={14} now={at} height={4} />
            {at >= 0 ? <Mark strip={strip} at={0} y1={y - 8} y2={y + 22} tone="fail" /> : null}
            <Label x={10} y={y + 34} anchor="start" size={10} mono tone="fail">
              {copy.failed(failedBy(rc, at))}
            </Label>
            {lb2At !== null && at >= lb2At ? (
              <Label x={342} y={y + 34} anchor="end" size={10} mono tone="on">
                {copy.answeredAt(seconds(lb2At))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
