import { COPY, type StageCopy } from "@/entities/pattern/catalog/shared-database/copy";
import { RECORDED } from "@/entities/pattern/catalog/shared-database/recordedRuns";
import {
  frameAt,
  isPerService,
  periodMs,
  playMs,
  type Frame,
  type SceneId,
} from "@/entities/pattern/catalog/shared-database/simulation";
import {
  packetOf,
  sceneWires,
  SERVICE_Y,
  SERVICES,
  wireTone,
} from "@/entities/pattern/catalog/shared-database/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import { STATE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 252;

/** The counter line under the header: what the recorded run measured for this scene. */
function counter(copy: StageCopy, scene: SceneId): { text: string; tone: Tone } | null {
  switch (scene) {
    case "rename":
      return {
        text: `${copy.failed(RECORDED.rename.failed, RECORDED.rename.queries)}, ${copy.otherTeams(RECORDED.rename.otherTeamsFailed)}`,
        tone: "fail",
      };
    case "typeChange":
      return {
        text: `${copy.noErrors}, ${copy.changedRows(RECORDED.typeChange.bigAccountsBefore, RECORDED.typeChange.bigAccountsAfter)}`,
        tone: "block",
      };
    case "lock":
      return {
        text: `${copy.busy(RECORDED.lock.busyShared, RECORDED.lock.attempts)}, ${copy.otherTable}`,
        tone: "fail",
      };
    case "perService":
      return {
        text: `${copy.migrations(RECORDED.perService.migrations)}, ${copy.perService(RECORDED.perService.failed, RECORDED.perService.changed)}`,
        tone: "on",
      };
    case "lint":
      return { text: copy.lintTotal(RECORDED.lint.crossTeam, RECORDED.lint.queries), tone: "fail" };
    default:
      return null;
  }
}

/** A table of the shared database, drawn as a strip under it. */
function TableChip({
  y,
  name,
  tone,
}: {
  readonly y: number;
  readonly name: string;
  readonly tone?: Tone;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe" ? STATE[tone] : null;
  return (
    <g>
      <rect
        x={222}
        y={y - 10}
        width={100}
        height={20}
        rx={5}
        fill={state ? state.soft : "white"}
        stroke={state ? state.strong : WIRE}
        strokeWidth={1.2}
      />
      <Label x={272} y={y} size={10} tone="on" mono>
        {name}
      </Label>
    </g>
  );
}

const LINT_ROWS = [
  ["customer.profile", "customers"],
  ["customer.over_limit", "customers"],
  ["order.receipt", "orders, customers"],
  ["order.credit_check", "customers"],
  ["order.history", "orders"],
  ["billing.dunning", "customers, orders"],
  ["billing.big_accounts", "customers"],
] as const;

function LintTable({ copy, frame }: { readonly copy: StageCopy; readonly frame: Frame }) {
  const shown = frame.ended ? LINT_ROWS.length : frame.index + 1;
  return (
    <g>
      {LINT_ROWS.slice(0, shown).map(([name, tables], row) => {
        const crossing = (RECORDED.lint.names as readonly string[]).includes(name);
        const y = 58 + row * 25;
        return (
          <g key={name}>
            <Label x={16} y={y} anchor="start" size={11} tone="on" mono>
              {name}
            </Label>
            <Label x={176} y={y} anchor="start" size={10} mono>
              {tables}
            </Label>
            <Label
              x={338}
              y={y}
              anchor="end"
              size={11}
              weight={700}
              tone={crossing ? "fail" : "on"}
            >
              {crossing ? copy.crossing : copy.inside}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

/**
 * One fixed timeline of the shared-database story, looping like a card thumbnail: three
 * services, the shared database (or each service's own), the request on the wire, a caption
 * naming it and the recorded counter for the scene.
 */
export function SharedDatabaseScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const loop = useLoopTime(periodMs(scene), playMs(scene));
  const frame = frameAt(scene, loop);
  const packet = packetOf(frame);
  const perService = isPerService(scene);
  const wires = sceneWires(perService);
  const count = counter(copy, scene);
  const caption = copy.caption[frame.beat.caption];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.header[scene]}>
      <Label x={12} y={14} anchor="start" size={11} weight={600} tone="on">
        {copy.header[scene]}
      </Label>
      {count && (frame.ended || scene === "perService" || scene === "lint") ? (
        <Label x={12} y={31} anchor="start" size={11} weight={650} tone={count.tone} mono>
          {count.text}
        </Label>
      ) : null}

      {scene === "lint" ? (
        <LintTable copy={copy} frame={frame} />
      ) : (
        <>
          {(Object.keys(wires) as (keyof typeof wires)[]).map((wire) =>
            wires[wire].length > 0 ? (
              <Lane key={wire} points={wires[wire]} tone={wireTone(packet, wire)} weight={1.4} />
            ) : null,
          )}
          {perService ? (
            <>
              <Label x={74} y={98} anchor="start" size={10}>
                {copy.api}
              </Label>
            </>
          ) : null}
          {SERVICES.map((service) => (
            <Node
              key={service}
              x={66}
              y={SERVICE_Y[service]}
              w={92}
              h={40}
              radius={8}
              role="service"
              glyph="service"
              glyphScale={0.7}
              label={copy.service[service]}
              fontSize={11}
              tone={frame.tones[service]}
            />
          ))}
          {perService ? (
            SERVICES.map((service) => (
              <Node
                key={service}
                x={272}
                y={SERVICE_Y[service]}
                w={92}
                h={40}
                radius={8}
                role="store"
                glyph="database"
                glyphScale={0.7}
                label={copy.ownDb}
                fontSize={11}
                tone={service === "customer" ? frame.tones.customersTable : undefined}
              />
            ))
          ) : (
            <>
              <Node
                x={272}
                y={100}
                w={100}
                h={56}
                radius={8}
                role="store"
                glyph="database"
                glyphScale={0.8}
                label={copy.sharedDb}
                fontSize={11}
                tone={frame.tones.db}
              />
              <TableChip y={150} name="customers" tone={frame.tones.customersTable} />
              <TableChip y={176} name="orders" tone={frame.tones.ordersTable} />
            </>
          )}
          {packet ? (
            <Packet
              points={wires[packet.wire]}
              t={packet.t}
              tone={packet.tone}
              r={5}
              {...(packet.mark ? { mark: packet.mark } : {})}
            />
          ) : null}
        </>
      )}

      <Label
        x={342}
        y={242}
        anchor="end"
        size={11}
        tone={frame.beat.tone === "on" ? "on" : frame.beat.tone}
      >
        {caption}
      </Label>
    </Diagram>
  );
}
