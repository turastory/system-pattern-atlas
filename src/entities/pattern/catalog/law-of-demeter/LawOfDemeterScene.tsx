import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/law-of-demeter/copy";
import {
  CLIENTS,
  ORDER_FORWARDERS,
  RECORDED,
} from "@/entities/pattern/catalog/law-of-demeter/recordedRuns";
import {
  clientRows,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/law-of-demeter/simulation";
import {
  CHANGE_AT,
  cellTone,
  litCount,
  rowY,
} from "@/entities/pattern/catalog/law-of-demeter/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function LawOfDemeterScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "ask":
      return <ChainScene {...props} split={false} />;
    case "split":
      return <ChainScene {...props} split />;
    case "tell":
      return <TellScene {...props} />;
    case "wide":
      return <WideScene {...props} />;
    case "lint":
      return <LintScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  role = "worker",
  tone,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly children?: ReactNode;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={5}
        fill={state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.16 : 1}
        stroke={state ? toneColor(tone) : INK}
        strokeWidth={state ? 1.5 : 1}
      />
      {children}
    </g>
  );
}

function NamedBox({
  x,
  y,
  w,
  name,
  role,
  tone,
  size = 8.5,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly size?: number;
}) {
  return (
    <Box x={x} y={y} w={w} h={22} role={role} tone={tone}>
      <Label x={x + w / 2} y={y + 11} size={size} mono tone="on">
        {name}
      </Label>
    </Box>
  );
}

function Summary({
  text,
  tone,
  y,
}: {
  readonly text: string;
  readonly tone: Tone;
  readonly y: number;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

const TOP = 34;
const BOTTOM = 184;
const MID = (TOP + BOTTOM) / 2;
const clientY = (index: number) => rowY(index, CLIENTS.length, TOP, BOTTOM);

/** Order, Customer and Address in a row; Address becomes shipping and billing once `split`. */
function ObjectRow({
  copy,
  split,
  customerTone,
  walk = "idle",
}: {
  readonly copy: Copy;
  readonly split: boolean;
  readonly customerTone?: Tone;
  /** Tone of the arrows from Order to Customer to Address, lit while clients walk the chain. */
  readonly walk?: Tone;
}) {
  return (
    <g>
      <Lane
        points={[
          [188, MID],
          [204, MID],
        ]}
        tone={walk}
        weight={walk === "idle" ? 0.9 : 1.4}
      />
      <Lane
        points={[
          [262, MID],
          [278, MID],
        ]}
        tone={walk}
        weight={walk === "idle" ? 0.9 : 1.4}
      />
      <NamedBox x={134} y={MID - 11} w={54} name={copy.order} role="gate" />
      <NamedBox
        x={204}
        y={MID - 11}
        w={58}
        name={copy.customer}
        role="service"
        tone={customerTone}
      />
      {split ? (
        <g>
          <NamedBox x={278} y={MID - 27} w={64} name={copy.shipping} role="store" tone="block" />
          <NamedBox x={278} y={MID + 5} w={64} name={copy.billing} role="store" tone="block" />
        </g>
      ) : (
        <NamedBox x={278} y={MID - 11} w={64} name={copy.address} role="store" />
      )}
    </g>
  );
}

function ClientBox({ index, tone }: { readonly index: number; readonly tone?: Tone }) {
  const client = CLIENTS[index];
  if (!client) return null;
  return (
    <NamedBox x={12} y={clientY(index) - 11} w={70} name={client.name} role="client" tone={tone} />
  );
}

/* ---------- Chapters 1 and 2: clients walk the chain; the address splits ---------- */

function ChainScene({ copy, share, ended, split }: SceneProps & { readonly split: boolean }) {
  const rows = clientRows("ask");
  const lit = litCount(rows.length, share);
  const changed = split && share >= CHANGE_AT;
  const { askBefore } = RECORDED.shape;
  const summary = summaryOf("ask");
  const height = 222;
  const laneTone = (index: number): Tone => {
    if (index >= lit) return "idle";
    return split ? "fail" : "block";
  };
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.clients}
      </Label>
      <Label x={103} y={14} size={8.5} weight={600} tone="on">
        {copy.chains}
      </Label>
      {changed ? (
        <Label x={WIDTH - 10} y={14} anchor="end" size={8.5} mono weight={600} tone="block">
          {copy.split}
        </Label>
      ) : null}
      {rows.map((row, index) => (
        <Lane
          key={row.client}
          points={[
            [118, clientY(index)],
            [134, MID],
          ]}
          tone={laneTone(index)}
          weight={index < lit ? 1.2 : 0.6}
          arrow={false}
        />
      ))}
      <ObjectRow copy={copy} split={changed} walk={lit > 0 ? (split ? "fail" : "block") : "idle"} />
      {rows.map((row, index) => (
        <g key={row.client}>
          <ClientBox index={index} tone={index < lit ? (split ? "fail" : "block") : undefined} />
          {index < lit || !split ? (
            <Label
              x={103}
              y={clientY(index)}
              size={9}
              mono
              weight={700}
              tone={split ? "fail" : "on"}
            >
              {row.chains}
            </Label>
          ) : null}
        </g>
      ))}
      {ended ? (
        <Summary
          y={height - 12}
          tone={split ? "fail" : "block"}
          text={
            split
              ? copy.splitSummary(summary.errors, summary.clientCodeFiles)
              : copy.askSummary(askBefore.chains, askBefore.chains3, askBefore.chainFiles)
          }
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: clients talk to the order only ---------- */

function TellScene({ copy, share, ended }: SceneProps) {
  const rows = clientRows("tell");
  const lit = litCount(rows.length + 1, share);
  const customerLit = lit > rows.length;
  const changed = share >= CHANGE_AT;
  const summary = summaryOf("tell");
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.clients}
      </Label>
      {changed ? (
        <Label x={WIDTH - 10} y={14} anchor="end" size={8.5} mono weight={600} tone="block">
          {copy.split}
        </Label>
      ) : null}
      {rows.map((row, index) => (
        <Lane
          key={row.client}
          points={[
            [82, clientY(index)],
            [134, MID],
          ]}
          tone={index < lit ? "probe" : "idle"}
          weight={index < lit ? 1.2 : 0.8}
          arrow={false}
        />
      ))}
      <ObjectRow copy={copy} split={changed} customerTone={cellTone(true, customerLit)} />
      {rows.map((row, index) => (
        <ClientBox key={row.client} index={index} tone={cellTone(row.broken, index < lit)} />
      ))}
      {customerLit ? (
        <Label x={233} y={MID + 40} size={8.5} mono weight={600} tone="fail">
          {copy.changed}
        </Label>
      ) : null}
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.tellSummary(summary.clientCodeFiles, summary.errors)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: the forwarding methods pile up ---------- */

function MethodBox({
  x,
  w,
  title,
  methods,
  tone,
}: {
  readonly x: number;
  readonly w: number;
  readonly title: string;
  readonly methods: readonly string[];
  readonly tone?: Tone;
}) {
  const h = 30 + methods.length * 14;
  return (
    <Box x={x} y={28} w={w} h={h} role="gate" tone={tone}>
      <Label x={x + w / 2} y={42} size={9} mono weight={700} tone="on">
        {title}
      </Label>
      {methods.map((method, index) => (
        <Label key={method} x={x + 12} y={60 + index * 14} anchor="start" size={8.5} mono tone="on">
          {method}
        </Label>
      ))}
    </Box>
  );
}

function WideScene({ copy, share, ended }: SceneProps) {
  const { askBefore, tellBefore } = RECORDED.shape;
  const all = ["ID", ...ORDER_FORWARDERS];
  const shown = Math.max(1, litCount(all.length, share));
  const forwarders = tellBefore.orderForwarders + tellBefore.customerForwarders;
  const height = 252;
  const grown = shown > 1;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={82} y={14} size={9} weight={600} tone="on">
        {copy.askPanel}
      </Label>
      <Label x={256} y={14} size={9} weight={600} tone="on">
        {copy.tellPanel}
      </Label>
      <MethodBox x={12} w={140} title={copy.order} methods={["ID", "Customer"]} />
      <Label x={82} y={104} size={8.5} mono tone="on">
        {copy.methods(copy.customer, askBefore.customerMethods)}
      </Label>
      <MethodBox
        x={170}
        w={172}
        title={copy.order}
        methods={all.slice(0, shown)}
        tone={grown ? "block" : undefined}
      />
      {ended ? (
        <g>
          <Label x={256} y={226} size={8.5} mono weight={600} tone="block">
            {copy.methods(copy.customer, tellBefore.customerMethods)}
          </Label>
          <Summary
            y={height - 6}
            tone="block"
            text={copy.wideSummary(forwarders, askBefore.orderLines, tellBefore.orderLines)}
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: what a syntax rule sees ---------- */

function LintScene({ copy, share, ended }: SceneProps) {
  const { eslint } = RECORDED;
  const rows: { file: string; note: string; reports: number; tone: Tone; missed?: boolean }[] = [
    { file: "ask.ts", note: copy.rows.ask, reports: eslint.ask, tone: "fail" },
    { file: "order.ts", note: copy.rows.example, reports: eslint.example, tone: "probe" },
    { file: "builder.ts", note: copy.rows.builder, reports: eslint.builder, tone: "block" },
    {
      file: "getters.ts",
      note: copy.rows.getters,
      reports: eslint.getters,
      tone: "probe",
      missed: true,
    },
  ];
  const total = rows.reduce((sum, row) => sum + Math.max(1, row.reports), 0);
  const lit = litCount(total, share);
  const height = 206;
  let offset = 0;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} mono weight={700} tone="on">
        {copy.rule}
      </Label>
      {rows.map((row, index) => {
        const y = 36 + index * 36;
        const start = offset;
        offset += Math.max(1, row.reports);
        const shown = Math.max(0, Math.min(row.reports, lit - start));
        const done = lit >= start + Math.max(1, row.reports);
        return (
          <g key={row.file}>
            <Label x={12} y={y + 7} anchor="start" size={9} mono weight={600} tone="on">
              {row.file}
            </Label>
            <Label x={12} y={y + 21} anchor="start" size={8} tone="on">
              {row.note}
            </Label>
            {Array.from({ length: row.reports }, (_, cell) => (
              <rect
                key={cell}
                x={112 + cell * 13}
                y={y + 2}
                width={10}
                height={18}
                rx={2}
                fill={cell < shown ? toneColor(row.tone) : "none"}
                fillOpacity={cell < shown ? 0.3 : 0}
                stroke={cell < shown ? toneColor(row.tone) : INK}
                strokeWidth={0.8}
              />
            ))}
            {done ? (
              <Label
                x={WIDTH - 10}
                y={y + 11}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={row.tone}
              >
                {row.missed ? copy.missed : copy.reports(row.reports)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? <Summary y={height - 12} tone="block" text={copy.lintSummary} /> : null}
    </Diagram>
  );
}
