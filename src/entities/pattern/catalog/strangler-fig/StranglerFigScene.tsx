import { COPY } from "@/entities/pattern/catalog/strangler-fig/copy";
import {
  driftAt,
  onNew,
  outcomeOf,
  SCENES,
  simulate,
  wrongAnswers,
  type SceneId,
  type Served,
  type SfRun,
} from "@/entities/pattern/catalog/strangler-fig/simulation";
import {
  legsOf,
  momentAt,
  OUT_SHARE,
  packetsAt,
  stepMsOf,
  type Anchors,
} from "@/entities/pattern/catalog/strangler-fig/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 252;
const HOLD_MS = 1_800;

type Copy = (typeof COPY)[keyof typeof COPY];

/** Boxes: left edge, top, width, height. */
const BOX = {
  client: [8, 92, 60, 40],
  facade: [92, 92, 80, 40],
  legacy: [200, 40, 82, 40],
  modern: [200, 144, 82, 40],
  db: [298, 92, 48, 40],
} as const;

const ANCHORS: Anchors = {
  clientOut: [68, 112],
  facadeIn: [92, 112],
  facadeOut: [172, 112],
  legacy: [200, 60],
  modern: [200, 164],
};

const call = (item: Served) => `${item.request.method} ${item.request.path}`;

function captionOf(copy: Copy, run: SfRun, item: Served): string {
  if (run.scenario.shadow)
    return item.wrong ? copy.steps.differ(call(item)) : copy.steps.same(call(item));
  if (
    item.request.method === "POST" &&
    item.system === "modern" &&
    !run.scenario.modern.countsOrders
  )
    return copy.steps.missed(call(item));
  if (item.wrong)
    return item.request.path.startsWith("/customers/")
      ? copy.steps.wrongCount(call(item))
      : copy.steps.wrongTotal(call(item));
  return copy.steps.served(call(item), item.system === "modern" ? copy.modern : copy.legacy);
}

/** One chapter's scene: a fixed run of the facade model, one request at a time. */
export function StranglerFigScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = simulate(SCENES[scene]);
  const length = run.served.length * stepMsOf(run);
  const time = useLoopTime(length + HOLD_MS, length);
  const moment = momentAt(run, Math.min(time, length));
  const ended = time >= length;
  const outcome = outcomeOf(scene, run);
  const index = moment.current?.step ?? run.served.length - 1;
  const item = moment.current ? run.served[moment.current.step] : undefined;
  const t = moment.current?.t ?? 0;
  const step = run.served[Math.max(0, index)]?.step ?? 0;
  const back = t >= OUT_SHARE;
  // Coming back, the packets retrace the legs from the far end.
  const share = back ? 1 - (t - OUT_SHARE) / (1 - OUT_SHARE) : t / OUT_SHARE;
  const packets = item ? packetsAt(legsOf(run, item, ANCHORS), Math.min(share, 0.999)) : [];
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      <Layout run={run} copy={copy} step={step} />
      {item
        ? packets.map(({ leg, t: local }) => {
            const copyOfRead = run.scenario.shadow !== undefined && leg[1] === ANCHORS.modern;
            const tone: Tone = copyOfRead
              ? back && item.wrong
                ? "fail"
                : "idle"
              : back && item.wrong && !run.scenario.shadow
                ? "fail"
                : "on";
            return (
              <Packet
                key={leg.join(" ")}
                points={leg}
                t={local}
                tone={tone}
                r={copyOfRead ? 3.5 : 4}
              />
            );
          })
        : null}
      <Counters run={run} done={moment.done} copy={copy} />
      {item && !ended ? (
        <Label x={10} y={HEIGHT - 32} anchor="start" size={10.5} weight={600} tone="on">
          {captionOf(copy, run, item)}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 12}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "all-at-once" || outcome === "drift" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

function Layout({
  run,
  copy,
  step,
}: {
  readonly run: SfRun;
  readonly copy: Copy;
  readonly step: number;
}) {
  const { scenario } = run;
  const lane = (from: Point, to: Point, dashed = false) => (
    <Lane points={[from, to]} tone="idle" weight={1} dashed={dashed} arrow={false} />
  );
  return (
    <g>
      {scenario.facade ? (
        <g>
          {lane([68, 112], [92, 112])}
          {lane([172, 112], [200, 60])}
          {lane([172, 112], [200, 164], Boolean(scenario.shadow))}
        </g>
      ) : (
        lane([68, 112], [200, 164])
      )}
      {lane([282, 60], [298, 104])}
      {lane([282, 164], [298, 120])}
      <Box id="client" role="client" name={copy.client} />
      {scenario.facade ? (
        <Box
          id="facade"
          role="gate"
          name={copy.facade}
          sub={scenario.shadow ? copy.shadowCopy : copy.step(step)}
        />
      ) : (
        <Box id="facade" role="gate" name={copy.cutover} faded />
      )}
      <Box
        id="legacy"
        role="service"
        name={copy.legacy}
        sub={scenario.facade ? undefined : copy.retired}
        faded={!scenario.facade}
      />
      <Box id="modern" role="worker" name={copy.modern} />
      <Box id="db" role="store" name="DB" sub={copy.db} small />
    </g>
  );
}

function Counters({
  run,
  done,
  copy,
}: {
  readonly run: SfRun;
  readonly done: number;
  readonly copy: Copy;
}) {
  const y = 206;
  const wrong = wrongAnswers(run, done);
  const drift = driftAt(run, done);
  if (run.scenario.shadow)
    return (
      <Label x={WIDTH - 8} y={y} anchor="end" size={10} mono tone={wrong > 0 ? "fail" : "on"}>
        {copy.differ(wrong, done)}
      </Label>
    );
  const showDrift = !run.scenario.modern.countsOrders && run.served.some((item) => item.drift > 0);
  return (
    <g>
      <Label x={10} y={y} anchor="start" size={10} mono tone="on">
        {copy.onNew(onNew(run, done), done)}
      </Label>
      <Label
        x={WIDTH - 8}
        y={y}
        anchor="end"
        size={10}
        mono
        tone={(showDrift ? drift : wrong) > 0 ? "fail" : "on"}
      >
        {showDrift ? copy.drift(drift) : copy.wrong(wrong)}
      </Label>
    </g>
  );
}

function Box({
  id,
  role,
  name,
  sub,
  faded = false,
  small = false,
}: {
  readonly id: keyof typeof BOX;
  readonly role: Role;
  readonly name: string;
  readonly sub?: string;
  readonly faded?: boolean;
  readonly small?: boolean;
}) {
  const [x, y, w, h] = BOX[id];
  return (
    <g opacity={faded ? 0.45 : 1}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={7}
        fill={ROLE_FILL[role]}
        stroke={INK}
        strokeDasharray={faded ? "4 3" : undefined}
      />
      <Label x={x + w / 2} y={sub ? y + h / 2 - 7 : y + h / 2} size={10} weight={600} tone="on">
        {name}
      </Label>
      {sub ? (
        <Label x={x + w / 2} y={y + h / 2 + 8} size={small ? 7.5 : 8.5} mono tone="on">
          {sub}
        </Label>
      ) : null}
    </g>
  );
}
