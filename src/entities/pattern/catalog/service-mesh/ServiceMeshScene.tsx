import { COPY } from "@/entities/pattern/catalog/service-mesh/copy";
import { RECORDED } from "@/entities/pattern/catalog/service-mesh/recordedRuns";
import {
  outcomeOf,
  SCENES,
  sidecarStats,
  simulate,
  type MeshRun,
  type SceneId,
} from "@/entities/pattern/catalog/service-mesh/simulation";
import {
  attemptsDone,
  momentAt,
  stepMsOf,
  stepsOf,
} from "@/entities/pattern/catalog/service-mesh/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Role } from "@/shared/sim/palette";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HOLD_MS = 1_800;
const ROW_Y = 70;
const BOX_H = 40;

type Copy = (typeof COPY)[keyof typeof COPY];

/** x of each box's left edge and its width, with and without sidecars. */
const LAYOUT = {
  mesh: {
    front: [8, 70],
    frontProxy: [86, 76],
    backProxy: [190, 76],
    back: [274, 70],
  },
  plain: {
    front: [10, 96],
    back: [246, 96],
  },
} as const;

/** The path an attempt takes from the front app to the back app. */
function pathOf(run: MeshRun): Point[] {
  const y = ROW_Y - 8;
  if (!run.scenario.sidecars) {
    const { front, back } = LAYOUT.plain;
    return [
      [front[0] + front[1] / 2, y],
      [back[0] + back[1] / 2, y],
    ];
  }
  const { front, back } = LAYOUT.mesh;
  return [
    [front[0] + front[1] / 2, y],
    [back[0] + back[1] / 2, y],
  ];
}

/** One chapter's scene: a fixed run of the retry model through the app and its sidecar. */
export function ServiceMeshScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = simulate(SCENES[scene]);
  const length = stepsOf(run) * stepMsOf(run);
  const time = useLoopTime(length + HOLD_MS, length);
  const moment = momentAt(run, Math.min(time, length));
  const ended = time >= length;
  const outcome = outcomeOf(scene, run);
  const intruder = run.scenario.intruder ?? false;
  const done = attemptsDone(run, moment.done);
  const shown = run.attempts.slice(0, done);
  const finishedCalls = shown.filter((attempt) => attempt.last);
  const appFailed = finishedCalls.filter((attempt) => attempt.callStatus !== 200).length;
  const stats = sidecarStats(run, done);
  const inIntruder = intruder && moment.current?.step === 0;
  const attemptIndex = moment.current ? moment.current.step - (intruder ? 1 : 0) : -1;
  const attempt = attemptIndex >= 0 ? run.attempts[attemptIndex] : undefined;
  const statsY = run.scenario.stats ? 174 : 0;
  const height = intruder ? 250 : run.scenario.stats ? 262 : 214;
  const caption = ended
    ? null
    : inIntruder
      ? copy.steps.intruder
      : attempt
        ? attempt.status === 200
          ? copy.steps.ok(attempt.call + 1)
          : attempt.last
            ? copy.steps.gaveUp(attempt.call + 1)
            : copy.steps.failed
        : null;
  const path = pathOf(run);
  const t = moment.current?.t ?? 0;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      <Pods run={run} copy={copy} />
      {intruder ? (
        <g>
          <Box x={168} y={136} w={92} h={28} role="client" name={copy.outsider} />
          <Lane
            points={[
              [214, 136],
              [228, ROW_Y + BOX_H + 2],
            ]}
            tone={moment.done > 0 || inIntruder ? "fail" : "idle"}
            weight={1}
            dashed
          />
          {moment.done > 0 ? (
            <Label x={214} y={174} size={9} mono tone="fail">
              {"certificate required"}
            </Label>
          ) : null}
        </g>
      ) : null}
      {inIntruder ? (
        <Packet
          points={[
            [214, 136],
            [228, ROW_Y + BOX_H + 2],
          ]}
          t={Math.min(1, t * 1.4)}
          tone={t > 0.7 ? "fail" : "on"}
          r={4}
        />
      ) : null}
      {attempt && moment.current ? (
        <Packet
          points={t < 0.55 ? path : [...path].reverse()}
          t={t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45}
          tone={t >= 0.55 && attempt.status !== 200 ? "fail" : "on"}
          r={4}
        />
      ) : null}
      <Label
        x={10}
        y={intruder ? 192 : 140}
        anchor="start"
        size={10}
        mono
        tone={appFailed > 0 ? "fail" : "on"}
      >
        {copy.appFailed(appFailed)}
      </Label>
      <Label x={WIDTH - 8} y={intruder ? 192 : 140} anchor="end" size={10} mono tone="on">
        {copy.atBack(shown.length)}
      </Label>
      {run.scenario.stats ? (
        <g>
          <rect
            x={88}
            y={statsY - 14}
            width={176}
            height={52}
            rx={6}
            fill={ROLE_FILL.worker}
            stroke={INK}
            strokeWidth={0.8}
          />
          {(
            [
              ["upstream_rq_total", stats.total],
              ["upstream_rq_retry", stats.retry],
              ["upstream_rq_retry_success", stats.retrySuccess],
            ] as const
          ).map(([name, value], index) => (
            <g key={name}>
              <Label x={96} y={statsY - 2 + index * 14} anchor="start" size={9} mono tone="on">
                {name}
              </Label>
              <Label x={256} y={statsY - 2 + index * 14} anchor="end" size={9} mono tone="on">
                {String(value)}
              </Label>
            </g>
          ))}
          <Lane
            points={[
              [121, ROW_Y + BOX_H],
              [121, statsY - 14],
            ]}
            tone="idle"
            weight={1}
            dashed
            arrow={false}
          />
        </g>
      ) : null}
      {caption ? (
        <Label x={10} y={height - 32} anchor="start" size={10.5} weight={600} tone="on">
          {caption}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 8}
          y={height - 12}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "amplified" ? "block" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

function Pods({ run, copy }: { readonly run: MeshRun; readonly copy: Copy }) {
  const { scenario } = run;
  const y = ROW_Y;
  const serverText = scenario.server === "down" ? copy.down : copy.flaky;
  if (!scenario.sidecars) {
    const { front, back } = LAYOUT.plain;
    return (
      <g>
        <Lane
          points={[
            [front[0] + front[1], y + BOX_H / 2],
            [back[0], y + BOX_H / 2],
          ]}
          tone="idle"
          weight={1}
        />
        <Box x={front[0]} y={y} w={front[1]} h={BOX_H} role="client" name={copy.front}>
          {`${copy.retryCode} ${scenario.appRetries}`}
        </Box>
        <Box x={back[0]} y={y} w={back[1]} h={BOX_H} role="service" name={copy.back}>
          {serverText}
        </Box>
      </g>
    );
  }
  const { front, frontProxy, backProxy, back } = LAYOUT.mesh;
  return (
    <g>
      {[
        [front[0] - 4, frontProxy[0] + frontProxy[1] + 4],
        [backProxy[0] - 4, back[0] + back[1] + 4],
      ].map(([left, right]) => (
        <rect
          key={left}
          x={left}
          y={y - 18}
          width={(right ?? 0) - (left ?? 0)}
          height={BOX_H + 30}
          rx={8}
          fill="none"
          stroke={INK}
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />
      ))}
      <Lane
        points={[
          [frontProxy[0] + frontProxy[1], y + BOX_H / 2],
          [backProxy[0], y + BOX_H / 2],
        ]}
        tone={scenario.mtls ? "probe" : "idle"}
        weight={scenario.mtls ? 2.2 : 1}
      />
      <Label x={176} y={y - 26} size={9} mono tone={scenario.mtls ? "probe" : "idle"}>
        {scenario.mtls ? copy.mtls : copy.plain}
      </Label>
      <Box x={front[0]} y={y} w={front[1]} h={BOX_H} role="client" name={copy.front}>
        {scenario.appRetries > 0 ? copy.appRetries(scenario.appRetries) : copy.noRetryCode}
      </Box>
      <Box x={frontProxy[0]} y={y} w={frontProxy[1]} h={BOX_H} role="gate" name={copy.sidecar}>
        {copy.retries(scenario.sidecarRetries)}
      </Box>
      <Box x={backProxy[0]} y={y} w={backProxy[1]} h={BOX_H} role="gate" name={copy.sidecar}>
        {":15443"}
      </Box>
      <Box x={back[0]} y={y} w={back[1]} h={BOX_H} role="service" name={copy.back}>
        {serverText}
      </Box>
    </g>
  );
}

function Box({
  x,
  y,
  w,
  h,
  role,
  name,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role: Role;
  readonly name: string;
  readonly children?: string;
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={ROLE_FILL[role]} stroke={INK} />
      <Label
        x={x + w / 2}
        y={children ? y + h / 2 - 7 : y + h / 2}
        size={10}
        weight={600}
        tone="on"
      >
        {name}
      </Label>
      {children ? (
        <Label x={x + w / 2} y={y + h / 2 + 8} size={8.5} mono tone="on">
          {children}
        </Label>
      ) : null}
    </g>
  );
}

/**
 * The recorded run: median GET latency direct and through two sidecars, and the memory of one
 * sidecar next to the back app. Bars grow one after another.
 */
export function MeshRunScene() {
  const copy = COPY[useLocale()].run;
  const rows = [
    { group: copy.latency, label: copy.direct, value: RECORDED.latency.direct.p50Ms, max: 0.4 },
    { group: copy.latency, label: copy.mesh, value: RECORDED.latency.mesh.p50Ms, max: 0.4 },
    { group: copy.memory, label: copy.app, value: RECORDED.memoryMiB.backApp, max: 18 },
    { group: copy.memory, label: copy.proxy, value: RECORDED.memoryMiB.backProxy, max: 18 },
  ];
  const growMs = 600;
  const playMs = growMs * rows.length;
  const time = useLoopTime(playMs + 3_000, playMs);
  const barX = 120;
  const barW = 170;
  const rowY = (index: number) => 52 + index * 26 + (index >= 2 ? 26 : 0);
  return (
    <Diagram width={WIDTH} height={210} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} weight={650} tone="on">
        {copy.title}
      </Label>
      {[copy.latency, copy.memory].map((group, index) => (
        <Label key={group} x={8} y={rowY(index * 2) - 18} anchor="start" size={9.5} mono>
          {group}
        </Label>
      ))}
      {rows.map((row, index) => {
        const grown = Math.min(1, Math.max(0, (time - index * growMs) / growMs));
        const y = rowY(index);
        const width = (barW * row.value * grown) / row.max;
        return (
          <g key={`${row.group}-${row.label}`}>
            <Label x={8} y={y} anchor="start" size={10} weight={600} tone="on">
              {row.label}
            </Label>
            <rect
              x={barX}
              y={y - 6}
              width={width}
              height={12}
              fill={index % 2 === 1 ? toneColor("probe") : INK}
            />
            {grown >= 1 ? (
              <Label x={barX + width + 5} y={y} anchor="start" size={9.5} mono tone="on">
                {String(row.value)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {time >= playMs ? (
        <Label x={WIDTH - 8} y={196} anchor="end" size={11} weight={700} tone="on">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
