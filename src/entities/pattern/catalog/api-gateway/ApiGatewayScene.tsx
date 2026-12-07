import { COPY } from "@/entities/pattern/catalog/api-gateway/copy";
import {
  outcomeOf,
  receivedBy,
  refusedAtServices,
  SCENES,
  screenMs,
  simulate,
  type GwRun,
  type Hop,
  type SceneId,
  type ServiceId,
} from "@/entities/pattern/catalog/api-gateway/simulation";
import {
  momentAt,
  OUT_SHARE,
  legsOf,
  packetsAt,
  stepMsOf,
  type Anchors,
} from "@/entities/pattern/catalog/api-gateway/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 262;
const HOLD_MS = 1_800;

type Copy = (typeof COPY)[keyof typeof COPY];

/** Boxes: left edge, top, width, height. */
const BOX = {
  client: [8, 80, 70, 40],
  gateway: [116, 80, 84, 40],
  orders: [262, 30, 82, 36],
  users: [262, 82, 82, 36],
  home: [116, 150, 84, 36],
} as const;

const ANCHORS: Anchors = {
  clientOut: [78, 100],
  gatewayIn: [116, 100],
  gatewayOut: [200, 100],
  gatewayDown: [158, 120],
  homeIn: [158, 150],
  homeOut: [200, 168],
  orders: [262, 48],
  users: [262, 100],
};

const SERVICES = ["orders", "users"] as const satisfies readonly ServiceId[];

function toneOf(hop: Hop): Tone {
  if (hop.status === 200) return "on";
  if (hop.status === 429) return "block";
  return "fail";
}

/** The request's packets at share `t` of its step: out leg by leg, then back the same way. */
function Packets({ hop, gateway, t }: { hop: Hop; gateway: boolean; t: number }) {
  const legs = legsOf(hop, ANCHORS, gateway);
  const back = t >= OUT_SHARE;
  const tone = back ? toneOf(hop) : "on";
  // Coming back, the packets retrace the legs from the far end.
  const share = back ? 1 - (t - OUT_SHARE) / (1 - OUT_SHARE) : t / OUT_SHARE;
  return (
    <g>
      {packetsAt(legs, Math.min(share, 0.999)).map(({ leg, t: local }) => (
        <Packet key={leg.join(" ")} points={leg} t={local} tone={tone} r={4} />
      ))}
    </g>
  );
}

/** One chapter's scene: a fixed run of the gateway model, one request at a time. */
export function ApiGatewayScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = simulate(SCENES[scene]);
  const length = run.hops.length * stepMsOf(run);
  const time = useLoopTime(length + HOLD_MS, length);
  const moment = momentAt(run, Math.min(time, length));
  const ended = time >= length;
  const outcome = outcomeOf(scene, run);
  const hop = moment.current ? run.hops[moment.current.step] : undefined;
  const caption = ended || !hop ? null : captionOf(copy, hop);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      <Layout run={run} copy={copy} />
      {hop && moment.current ? (
        <Packets hop={hop} gateway={run.scenario.gateway} t={moment.current.t} />
      ) : null}
      <Counters run={run} done={moment.done} copy={copy} />
      {caption ? (
        <Label x={10} y={HEIGHT - 32} anchor="start" size={10.5} weight={600} tone="on">
          {caption}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 12}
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

function captionOf(copy: Copy, hop: Hop): string {
  const path = hop.request.path;
  if (hop.status === 0) return copy.steps.down(path);
  if (hop.status === 429) return copy.steps.limited(path);
  if (hop.status === 401) return copy.steps.refused(path);
  return copy.steps.ok(path);
}

function Layout({ run, copy }: { readonly run: GwRun; readonly copy: Copy }) {
  const { scenario } = run;
  const aggregate = scenario.requests.some((request) => request.path.startsWith("/home/"));
  const gatewayText = scenario.gatewayDown
    ? copy.down
    : scenario.perUser
      ? copy.bucket(scenario.perUser.maxTokens)
      : scenario.authAt === "gateway"
        ? copy.jwt
        : copy.route;
  const serviceText = scenario.authAt === "service" ? copy.authCheck : undefined;
  return (
    <g>
      {scenario.gateway ? (
        <g>
          <Lane
            points={[
              [BOX.client[0] + BOX.client[2], 100],
              [BOX.gateway[0], 100],
            ]}
            tone="idle"
            weight={1}
          />
          <Label x={97} y={70} size={8.5} mono>
            {copy.rtt(scenario.rttMs)}
          </Label>
          {SERVICES.map((id) => (
            <Lane
              key={id}
              points={[
                [BOX.gateway[0] + BOX.gateway[2], 100],
                [BOX[id][0], BOX[id][1] + BOX[id][3] / 2],
              ]}
              tone="idle"
              weight={1}
              dashed={scenario.gatewayDown}
            />
          ))}
          {aggregate ? (
            <g>
              <Lane
                points={[
                  [158, BOX.gateway[1] + BOX.gateway[3]],
                  [158, BOX.home[1]],
                ]}
                tone="idle"
                weight={1}
              />
              {SERVICES.map((id) => (
                <Lane
                  key={id}
                  points={[ANCHORS.homeOut, ANCHORS[id]]}
                  tone="idle"
                  weight={1}
                  dashed
                />
              ))}
              <Box id="home" role="service" name="home" />
            </g>
          ) : null}
          <Box
            id="gateway"
            role="gate"
            name={copy.gateway}
            sub={gatewayText}
            subTone={scenario.gatewayDown ? "fail" : "on"}
          />
        </g>
      ) : (
        SERVICES.map((id) => (
          <Lane
            key={id}
            points={[
              [BOX.client[0] + BOX.client[2], 100],
              [BOX[id][0], BOX[id][1] + BOX[id][3] / 2],
            ]}
            tone="idle"
            weight={1}
          />
        ))
      )}
      <Box
        id="client"
        role="client"
        name={copy.client}
        sub={copy.addresses(scenario.gateway ? 1 : 2)}
      />
      {SERVICES.map((id) => (
        <Box key={id} id={id} role="service" name={id} sub={serviceText} />
      ))}
    </g>
  );
}

function Counters({
  run,
  done,
  copy,
}: {
  readonly run: GwRun;
  readonly done: number;
  readonly copy: Copy;
}) {
  const y = 212;
  if (run.scenario.requests.some((request) => request.screen !== undefined)) {
    const shownScreens = new Set(run.hops.slice(0, done).map((hop) => hop.request.screen ?? 0));
    const finished = screenMs(run).filter((_, index) => {
      const screen = index + 1;
      const last = run.hops.findLastIndex((hop) => hop.request.screen === screen);
      return shownScreens.has(screen) && done > last;
    });
    return (
      <g>
        {finished.map((ms, index) => (
          <Label
            key={index}
            x={index === 0 ? 10 : WIDTH - 8}
            y={y}
            anchor={index === 0 ? "start" : "end"}
            size={10}
            mono
            tone={run.scenario.gatewayDown ? "fail" : "on"}
          >
            {run.scenario.gatewayDown ? copy.screenFailed(index + 1) : copy.screen(index + 1, ms)}
          </Label>
        ))}
      </g>
    );
  }
  const received = receivedBy(run, done);
  const atServices = received.orders + received.users;
  const stopped = run.hops
    .slice(0, done)
    .filter((hop) => hop.stopAt === "gateway" && hop.status !== 200).length;
  const refused = refusedAtServices(run, done);
  return (
    <g>
      <Label x={10} y={y} anchor="start" size={10} mono tone="on">
        {copy.atServices(atServices)}
      </Label>
      {run.scenario.authAt === "service" ? (
        <Label x={WIDTH - 8} y={y} anchor="end" size={10} mono tone={refused > 0 ? "fail" : "on"}>
          {copy.refusedAtServices(refused)}
        </Label>
      ) : (
        <Label
          x={WIDTH - 8}
          y={y}
          anchor="end"
          size={10}
          mono
          tone={stopped > 0 ? (run.scenario.perUser ? "block" : "fail") : "on"}
        >
          {copy.stoppedAtGateway(stopped)}
        </Label>
      )}
    </g>
  );
}

function Box({
  id,
  role,
  name,
  sub,
  subTone = "on",
}: {
  readonly id: keyof typeof BOX;
  readonly role: Role;
  readonly name: string;
  readonly sub?: string;
  readonly subTone?: Tone;
}) {
  const [x, y, w, h] = BOX[id];
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={ROLE_FILL[role]} stroke={INK} />
      <Label x={x + w / 2} y={sub ? y + h / 2 - 7 : y + h / 2} size={10} weight={600} tone="on">
        {name}
      </Label>
      {sub ? (
        <Label x={x + w / 2} y={y + h / 2 + 8} size={8.5} mono tone={subTone}>
          {sub}
        </Label>
      ) : null}
    </g>
  );
}
