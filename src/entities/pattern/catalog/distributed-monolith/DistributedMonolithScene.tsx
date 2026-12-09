import { COPY, type StageCopy } from "@/entities/pattern/catalog/distributed-monolith/copy";
import { RECORDED } from "@/entities/pattern/catalog/distributed-monolith/recordedRuns";
import {
  DOWNSTREAM,
  frameAt,
  isBounded,
  periodMs,
  playMs,
  type Frame,
  type SceneId,
  type WireId,
} from "@/entities/pattern/catalog/distributed-monolith/simulation";
import {
  CONSUMERS,
  contractCheck,
  grouped,
  ORDER_AT,
  packetsOf,
  QUEUE_AT,
  sceneWires,
  SERVICE_Y,
  wireTone,
} from "@/entities/pattern/catalog/distributed-monolith/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 254;

/** The counter line under the header: what the seeded model's recorded run counted. */
function counter(copy: StageCopy, scene: SceneId): { lines: readonly string[]; tone: Tone } | null {
  const { monolith, bounded, params } = RECORDED;
  switch (scene) {
    case "lockstep":
      return {
        lines: [
          copy.lockstep(monolith.lockstepReleases, params.changes),
          copy.touched(monolith.meanTouched.toFixed(2)),
        ],
        tone: "fail",
      };
    case "chain":
      return {
        lines: [
          copy.accepted(monolith.acceptedPct.toFixed(2)),
          copy.notifyDown(grouped(monolith.notifyDownAccepted), grouped(params.requests)),
        ],
        tone: "fail",
      };
    case "bounded":
      return {
        lines: [copy.oneAtATime(bounded.deploys), copy.touched(bounded.meanTouched.toFixed(2))],
        tone: "on",
      };
    case "async":
      return {
        lines: [
          copy.notifyDown(grouped(bounded.notifyDownAccepted), grouped(params.requests)),
          copy.deferred(grouped(bounded.notifyDownDeferred)),
        ],
        tone: "on",
      };
    default:
      return null;
  }
}

/** The contract scene: payment's candidate checked against the consumers in production. */
function ContractTable({ copy, frame }: { readonly copy: StageCopy; readonly frame: Frame }) {
  const isExpand = frame.index >= 2;
  const { candidate, check } = contractCheck(isExpand);
  const shown = frame.ended ? 4 : frame.index % 2 === 0 ? 2 : 4;
  return (
    <g>
      <Label x={16} y={58} anchor="start" size={11} weight={650} tone="on">
        {copy.candidate}
      </Label>
      <Label x={16} y={76} anchor="start" size={11} tone="on" mono>
        {candidate.fields.join(", ")}
      </Label>
      {CONSUMERS.map((consumer, row) => {
        const broken = check.broken.find((entry) => entry.consumer === consumer.consumer);
        const y = 112 + row * 28;
        return (
          <g key={consumer.consumer}>
            <Label x={28} y={y} anchor="start" size={11} tone="on" mono>
              {copy.reads(consumer.consumer, consumer.reads.join(", "))}
            </Label>
            {shown >= 4 ? (
              <Label
                x={338}
                y={y}
                anchor="end"
                size={11}
                weight={700}
                tone={broken ? "fail" : "on"}
              >
                {broken ? copy.missing(broken.missing.join(", ")) : copy.pass}
              </Label>
            ) : null}
          </g>
        );
      })}
      {shown >= 4 ? (
        <Label
          x={16}
          y={190}
          anchor="start"
          size={13}
          weight={700}
          tone={check.isDeployable ? "on" : "fail"}
          mono
        >
          {copy.verdict(check.isDeployable)}
        </Label>
      ) : null}
    </g>
  );
}

/**
 * One fixed timeline of the distributed-monolith story, looping like a card thumbnail: the order
 * service and the four it depends on, each with its model or contract version, the requests on
 * the wires, a caption naming the step and the recorded counter for the scene.
 */
export function DistributedMonolithScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const loop = useLoopTime(periodMs(scene), playMs(scene));
  const frame = frameAt(scene, loop);
  const packets = packetsOf(frame);
  const bounded = isBounded(scene);
  const wires = sceneWires(bounded);
  const count = counter(copy, scene);
  const captionTone: Tone = frame.beat.sends?.some((send) => send.tone === "fail") ? "fail" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.header[scene]}>
      <Label x={12} y={14} anchor="start" size={11} weight={600} tone="on">
        {copy.header[scene]}
      </Label>
      {count
        ? count.lines.map((line, row) => (
            <Label
              key={line}
              x={12}
              y={31 + row * 15}
              anchor="start"
              size={11}
              weight={650}
              tone={count.tone}
              mono
            >
              {line}
            </Label>
          ))
        : null}

      {scene === "contract" ? (
        <ContractTable copy={copy} frame={frame} />
      ) : (
        <>
          {(Object.keys(wires) as WireId[]).map((wire) => (
            <Lane
              key={wire}
              points={wires[wire] ?? []}
              tone={wireTone(packets, wire)}
              weight={1.4}
            />
          ))}
          <Node
            x={ORDER_AT[0]}
            y={ORDER_AT[1]}
            w={92}
            h={46}
            radius={8}
            role="service"
            glyph="service"
            glyphScale={0.75}
            label="order"
            fontSize={11}
            tone={frame.tones.order}
          />
          {frame.versions.order ? (
            <Label x={ORDER_AT[0]} y={ORDER_AT[1] + 34} size={10} mono>
              {frame.versions.order}
            </Label>
          ) : null}
          {DOWNSTREAM.map((service) => (
            <g key={service}>
              <Node
                x={270}
                y={SERVICE_Y[service]}
                w={92}
                h={38}
                radius={8}
                role="service"
                glyph="service"
                glyphScale={0.65}
                label={service}
                fontSize={11}
                tone={frame.tones[service]}
              />
              {frame.versions[service] ? (
                <Label x={320} y={SERVICE_Y[service]} anchor="start" size={10} mono>
                  {frame.versions[service]}
                </Label>
              ) : null}
            </g>
          ))}
          {bounded ? (
            <Node
              x={QUEUE_AT[0]}
              y={QUEUE_AT[1]}
              w={50}
              h={24}
              radius={6}
              role="queue"
              label={copy.queue}
              fontSize={10}
              tone={frame.tones.queue}
            />
          ) : null}
          {packets.map((packet, index) => (
            <Packet
              key={`${packet.wire}-${index}`}
              points={wires[packet.wire] ?? []}
              t={packet.t}
              tone={packet.tone}
              r={5}
              {...(packet.mark ? { mark: packet.mark } : {})}
            />
          ))}
        </>
      )}

      <Label x={342} y={244} anchor="end" size={11} tone={captionTone}>
        {copy.caption[frame.beat.caption]}
      </Label>
    </Diagram>
  );
}
