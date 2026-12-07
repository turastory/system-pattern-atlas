import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/facade/copy";
import {
  CLIENTS,
  GROWN_METHODS,
  RECORDED,
  SUBSYSTEMS,
} from "@/entities/pattern/catalog/facade/recordedRuns";
import {
  clientChanges,
  facadeChange,
  summaryOf,
  touched,
  type SceneId,
} from "@/entities/pattern/catalog/facade/simulation";
import { CHANGE_AT, cellTone, litCount, rowY } from "@/entities/pattern/catalog/facade/stage";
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
export function FacadeScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "direct":
      return <DirectScene {...props} />;
    case "changeDirect":
      return <ChangeDirectScene {...props} />;
    case "facade":
      return <FacadeChangeScene {...props} />;
    case "bypass":
      return <BypassScene {...props} />;
    case "grown":
      return <GrownScene {...props} />;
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
    <Box x={x} y={y} w={w} h={24} role={role} tone={tone}>
      <Label x={x + w / 2} y={y + 12} size={size} mono tone="on">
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
    <Label x={WIDTH - 10} y={y} anchor="end" size={11.5} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/** The subsystems in a column on the right; shipping turns amber once `changed`. */
function SubsystemColumn({
  top,
  bottom,
  changed = false,
}: {
  readonly top: number;
  readonly bottom: number;
  readonly changed?: boolean;
}) {
  return (
    <g>
      {SUBSYSTEMS.map((name, index) => (
        <NamedBox
          key={name}
          x={262}
          y={rowY(index, SUBSYSTEMS.length, top, bottom) - 12}
          w={80}
          name={name}
          role="service"
          tone={changed && name === "shipping" ? "block" : undefined}
        />
      ))}
    </g>
  );
}

/* ---------- Chapter 1: every client calls every subsystem ---------- */

function DirectScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(CLIENTS.length, share);
  const { directBefore } = RECORDED.shape;
  const height = 210;
  const [top, bottom] = [30, 174];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.clients}
      </Label>
      <Label x={WIDTH - 10} y={14} anchor="end" size={9.5} weight={600} tone="on">
        {copy.subsystems}
      </Label>
      {CLIENTS.map((client, c) =>
        SUBSYSTEMS.map((sub, s) => (
          <Lane
            key={`${client}-${sub}`}
            points={[
              [98, rowY(c, CLIENTS.length, top, bottom)],
              [262, rowY(s, SUBSYSTEMS.length, top, bottom)],
            ]}
            tone={c < lit ? "block" : "idle"}
            weight={c < lit ? 1.2 : 0.6}
            arrow={false}
          />
        )),
      )}
      {CLIENTS.map((client, index) => (
        <NamedBox
          key={client}
          x={12}
          y={rowY(index, CLIENTS.length, top, bottom) - 12}
          w={86}
          name={client}
          role="client"
          tone={index < lit ? "block" : undefined}
        />
      ))}
      <SubsystemColumn top={top} bottom={bottom} />
      {ended ? (
        <Summary
          y={height - 14}
          tone="block"
          text={copy.directSummary(directBefore.imports, directBefore.calls, directBefore.lines)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: the shipping change reaches every client ---------- */

function DiffCell({
  x,
  y,
  w,
  name,
  diff,
  lit,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly diff: { readonly added: number; readonly removed: number };
  readonly lit: boolean;
}) {
  const changed = touched(diff);
  return (
    <Box x={x} y={y} w={w} h={22} tone={cellTone(changed, lit)}>
      <Label x={x + 6} y={y + 11} anchor="start" size={8} mono tone="on">
        {name}
      </Label>
      {lit && changed ? (
        <Label x={x + w - 6} y={y + 11} anchor="end" size={8} mono weight={700} tone="fail">
          {`+${diff.added} -${diff.removed}`}
        </Label>
      ) : null}
    </Box>
  );
}

function ShippingBox({ copy, changed }: { readonly copy: Copy; readonly changed: boolean }) {
  return (
    <g>
      <NamedBox
        x={131}
        y={8}
        w={90}
        name="shipping"
        role="service"
        tone={changed ? "block" : undefined}
      />
      {changed ? (
        <Label x={176} y={44} size={8.5} mono weight={600} tone="block">
          {copy.shippingChanged}
        </Label>
      ) : null}
    </g>
  );
}

function ChangeDirectScene({ copy, share, ended }: SceneProps) {
  const changes = clientChanges("direct");
  const lit = litCount(changes.length, share);
  const summary = summaryOf("direct");
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <ShippingBox copy={copy} changed={share >= CHANGE_AT} />
      {changes.map((change, index) => {
        const y = 62 + index * 32;
        const on = index < lit;
        return (
          <g key={change.client}>
            <Label x={12} y={y + 11} anchor="start" size={9} weight={600} tone="on">
              {change.client}
            </Label>
            <DiffCell
              x={98}
              y={y}
              w={128}
              name={`${change.client}.go`}
              diff={change.code}
              lit={on}
            />
            <DiffCell x={234} y={y} w={108} name={copy.test} diff={change.test} lit={on} />
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="fail"
          text={copy.changeSummary(summary.clientFiles, summary.added, summary.removed)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the same change behind a facade ---------- */

function FacadeChangeScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(CLIENTS.length + 1, share);
  const facadeLit = lit > CLIENTS.length;
  const change = facadeChange("facade");
  const summary = summaryOf("facade");
  const { directBefore, facadeBefore } = RECORDED.shape;
  const height = 236;
  const [top, bottom] = [30, 174];
  const mid = (top + bottom) / 2;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} weight={600} tone="on">
        {copy.clients}
      </Label>
      <Label x={WIDTH - 10} y={14} anchor="end" size={9.5} weight={600} tone="on">
        {copy.subsystems}
      </Label>
      {CLIENTS.map((client, index) => (
        <Lane
          key={client}
          points={[
            [92, rowY(index, CLIENTS.length, top, bottom)],
            [134, mid],
          ]}
          tone="idle"
          weight={0.8}
          arrow={false}
        />
      ))}
      {SUBSYSTEMS.map((sub, index) => (
        <Lane
          key={sub}
          points={[
            [222, mid],
            [262, rowY(index, SUBSYSTEMS.length, top, bottom)],
          ]}
          tone="idle"
          weight={0.8}
          arrow={false}
        />
      ))}
      {CLIENTS.map((client, index) => (
        <NamedBox
          key={client}
          x={12}
          y={rowY(index, CLIENTS.length, top, bottom) - 12}
          w={80}
          name={client}
          role="client"
          tone={cellTone(false, index < lit)}
        />
      ))}
      <Box x={134} y={mid - 30} w={88} h={60} role="gate" tone={cellTone(true, facadeLit)}>
        <Label x={178} y={mid - 12} size={8.5} mono weight={700} tone="on">
          {copy.facade}
        </Label>
        <Label x={178} y={mid + 4} size={8} mono tone="on">
          PlaceOrder
        </Label>
        {facadeLit ? (
          <Label x={178} y={mid + 19} size={8} mono weight={700} tone="fail">
            {copy.diff(
              change.code.added + change.test.added,
              change.code.removed + change.test.removed,
            )}
          </Label>
        ) : null}
      </Box>
      <SubsystemColumn top={top} bottom={bottom} changed={share >= CHANGE_AT} />
      {ended ? (
        <g>
          <Label x={WIDTH - 10} y={height - 32} anchor="end" size={9.5} mono tone="on">
            {copy.lines(directBefore.lines, facadeBefore.lines)}
          </Label>
          <Summary
            y={height - 12}
            tone="probe"
            text={copy.facadeSummary(
              summary.clientFiles,
              summary.callerFiles,
              summary.added,
              summary.removed,
            )}
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: the facade doesn't close the subsystems ---------- */

function BypassScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(CLIENTS.length * 2, share);
  const { depguard } = RECORDED;
  const height = 226;
  const rows = [
    {
      label: copy.directRow,
      tone: "fail" as Tone,
      offset: 0,
      y: 112,
      flagged: depguard.directBefore,
    },
    {
      label: copy.facadeRow,
      tone: "probe" as Tone,
      offset: CLIENTS.length,
      y: 158,
      flagged: depguard.facadeBefore,
    },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Lane
        points={[
          [102, 22],
          [262, 22],
        ]}
        tone="on"
        weight={1.2}
      />
      <NamedBox x={12} y={10} w={90} name={copy.preview} role="client" />
      <NamedBox x={262} y={10} w={80} name={copy.pricing} role="service" />
      <NamedBox x={134} y={40} w={88} name={copy.facade} role="gate" />
      <Label x={176} y={88} size={9} mono weight={600} tone="on">
        {copy.depguard}
      </Label>
      {rows.map((row) => {
        const done = row.offset + CLIENTS.length <= lit;
        return (
          <g key={row.label}>
            <Label x={12} y={row.y + 11} anchor="start" size={9} weight={600} tone="on">
              {row.label}
            </Label>
            {CLIENTS.map((client, index) => (
              <NamedBox
                key={client}
                x={90 + index * 63}
                y={row.y}
                w={60}
                size={7.5}
                name={client}
                tone={row.offset + index < lit ? row.tone : undefined}
              />
            ))}
            {done ? (
              <Label x={WIDTH - 10} y={row.y + 34} anchor="end" size={8.5} mono tone={row.tone}>
                {copy.flagged(row.flagged.issues, row.flagged.files)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 10}
          tone="probe"
          text={copy.bypassSummary(depguard.directBefore.issues, depguard.facadeBefore.issues)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the facade grows ---------- */

function GrownScene({ copy, share, ended }: SceneProps) {
  const shown = Math.max(1, litCount(GROWN_METHODS.length, share));
  const { previewDeps } = RECORDED;
  // PreviewPrice moved onto the facade: from then on the preview depends on every package.
  const deps = shown >= 2 ? previewDeps.facadeGrown : previewDeps.facadeBefore;
  const height = 204;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={12} y={12} w={150} h={116} role="gate" tone={shown > 1 ? "block" : undefined}>
        <Label x={87} y={26} size={9} mono weight={700} tone="on">
          {copy.facade}
        </Label>
        {GROWN_METHODS.slice(0, shown).map((method, index) => (
          <Label key={method} x={24} y={46 + index * 17} anchor="start" size={8.5} mono tone="on">
            {method}
          </Label>
        ))}
      </Box>
      <Label x={87} y={142} size={9} mono weight={600} tone={shown > 1 ? "block" : "on"}>
        {copy.methods(shown)}
      </Label>
      <Label x={WIDTH - 10} y={20} anchor="end" size={8.5} weight={600} tone="on">
        {copy.deps}
      </Label>
      {previewDeps.facadeGrown.map((pkg, index) => {
        const on = (deps as readonly string[]).includes(pkg);
        const added = on && !(previewDeps.facadeBefore as readonly string[]).includes(pkg);
        return (
          <NamedBox
            key={pkg}
            x={222}
            y={32 + index * 26}
            w={120}
            name={pkg}
            role="service"
            tone={on ? (added ? "fail" : "probe") : undefined}
          />
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="fail"
          text={copy.grownSummary(previewDeps.facadeBefore.length, previewDeps.facadeGrown.length)}
        />
      ) : null}
    </Diagram>
  );
}
