import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/state/copy";
import { placesOf, RECORDED } from "@/entities/pattern/catalog/state/recordedRuns";
import {
  FLAG_CHECKS,
  FLAG_EVENTS,
  HAPPY,
  LAB_STATES,
  LAB_TABLE,
  MACHINE_EVENTS,
  nextStatus,
  replayFlags,
  replayMachine,
  replayTable,
  SHORTEST,
  STATUSES,
  type FlagEvent,
  type Flags,
  type SceneId,
  type Step,
} from "@/entities/pattern/catalog/state/simulation";
import { arrived, stepTone } from "@/entities/pattern/catalog/state/stage";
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
export function StateScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "flags":
      return <FlagsScene {...props} />;
    case "property":
      return <PropertyScene {...props} />;
    case "table":
      return <TableScene {...props} />;
    case "addState":
      return <AddStateScene {...props} />;
    case "objects":
      return <ObjectsScene {...props} />;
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

function Summary({
  text,
  tone,
  y,
  size = 11,
}: {
  readonly text: string;
  readonly tone: Tone;
  readonly y: number;
  readonly size?: number;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={size} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/** The events of a replay as chips in a row; each shows how it landed once it has arrived. */
function EventChips({
  steps,
  shown,
  copy,
  y,
}: {
  readonly steps: readonly Step[];
  readonly shown: number;
  readonly copy: Copy;
  readonly y: number;
}) {
  return (
    <g>
      {steps.map((step, index) => {
        const x = 12 + index * 84;
        const on = index < shown;
        const tone = on ? stepTone(step) : undefined;
        return (
          <g key={`${step.event}-${index}`}>
            <Box x={x} y={y} w={76} h={24} role="client" tone={tone === "on" ? undefined : tone}>
              <Label x={x + 38} y={y + 12} size={8.5} mono weight={700} tone="on">
                {step.event}
              </Label>
            </Box>
            {on ? (
              <Label x={x + 38} y={y + 34} size={7.5} tone={tone === "on" ? "on" : tone}>
                {step.accepted ? copy.accepted : copy.rejected}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

const FLAG_NAMES: readonly (keyof Flags)[] = ["isPaid", "isShipped", "isDelivered", "isCancelled"];

/** The order's four flags, lit when set; `alarm` marks a flag set by a rule-breaking event. */
function FlagColumn({
  flags,
  alarm,
  copy,
  y,
}: {
  readonly flags: Flags;
  readonly alarm?: keyof Flags;
  readonly copy: Copy;
  readonly y: number;
}) {
  return (
    <g>
      <Label x={12} y={y} anchor="start" size={8.5} weight={600} tone="on">
        {copy.flags}
      </Label>
      {FLAG_NAMES.map((name, index) => {
        const rowY = y + 12 + index * 24;
        const set = flags[name];
        const tone: Tone | undefined = !set ? undefined : name === alarm ? "fail" : "block";
        return (
          <Box key={name} x={12} y={rowY} w={112} h={20} tone={tone}>
            <Label x={20} y={rowY + 10} anchor="start" size={8} mono tone="on">
              {name}
            </Label>
            <Label x={116} y={rowY + 10} anchor="end" size={8} mono weight={700} tone="on">
              {set ? "true" : "false"}
            </Label>
          </Box>
        );
      })}
    </g>
  );
}

/** Flags after the first `shown` events of a replay. */
function flagsAfter(events: readonly FlagEvent[], shown: number): Flags {
  return replayFlags(events.slice(0, shown)).flags;
}

/* ---------- Chapter 1: one flag per step ---------- */

function FlagsScene({ copy, share, ended }: SceneProps) {
  const events: FlagEvent[] = ["pay", "ship", "deliver"];
  const { steps } = replayFlags(events);
  const shown = arrived(steps.length, share);
  const height = 210;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <EventChips steps={steps} shown={shown} copy={copy} y={8} />
      <FlagColumn flags={flagsAfter(events, shown)} copy={copy} y={62} />
      <Label x={140} y={62} anchor="start" size={8.5} weight={600} tone="on">
        {copy.checks}
      </Label>
      {FLAG_EVENTS.map((event, index) => {
        const y = 74 + index * 24;
        const active = shown > 0 && steps[shown - 1]?.event === event;
        return (
          <Box key={event} x={140} y={y} w={202} h={20} tone={active ? "block" : undefined}>
            <Label x={146} y={y + 10} anchor="start" size={7.5} mono weight={700} tone="on">
              {event}
            </Label>
            <Label x={336} y={y + 10} anchor="end" size={7.5} mono tone="on">
              {FLAG_CHECKS[event]}
            </Label>
          </Box>
        );
      })}
      {ended ? (
        <Summary y={height - 12} tone="on" text={copy.status(steps.at(-1)?.after ?? "")} />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: pay, cancel, ship ---------- */

function PropertyScene({ copy, share, ended }: SceneProps) {
  const { steps } = replayFlags(SHORTEST);
  const shown = arrived(steps.length, share);
  const broken = steps.slice(0, shown).find((step) => step.broke);
  const run = RECORDED.property.flagsBefore;
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <EventChips steps={steps} shown={shown} copy={copy} y={8} />
      <FlagColumn
        flags={flagsAfter(SHORTEST, shown)}
        alarm={broken ? "isShipped" : undefined}
        copy={copy}
        y={62}
      />
      {shown > 0 ? (
        <Label x={WIDTH - 10} y={86} anchor="end" size={9.5} mono weight={700} tone="on">
          {copy.status(steps[shown - 1]?.after ?? "")}
        </Label>
      ) : null}
      {broken?.broke ? (
        <Label x={WIDTH - 10} y={110} anchor="end" size={9.5} weight={700} tone="fail">
          {copy.broke(broken.broke)}
        </Label>
      ) : null}
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.propertySummary(run.violations, run.sequences)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: the transition table ---------- */

const COL_X = 92;
const COL_W = 62;

function TableScene({ copy, share, ended }: SceneProps) {
  const steps = replayTable(SHORTEST);
  const shown = arrived(steps.length, share);
  const current = shown === 0 ? "created" : (steps[shown - 1]?.after ?? "created");
  const last = shown > 0 ? steps[shown - 1] : undefined;
  const from = shown > 1 ? (steps[shown - 2]?.after ?? "created") : "created";
  const run = RECORDED.property.tableBefore;
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {FLAG_EVENTS.map((event, c) => (
        <Label
          key={event}
          x={COL_X + c * (COL_W + 2) + COL_W / 2}
          y={12}
          size={8.5}
          mono
          weight={700}
          tone={last?.event === event ? "on" : "idle"}
        >
          {event}
        </Label>
      ))}
      {LAB_STATES.map((state, r) => {
        const y = 24 + r * 24;
        const isCurrent = state === current;
        return (
          <g key={state}>
            <Box x={12} y={y} w={76} h={22} role="gate" tone={isCurrent ? "block" : undefined}>
              <Label x={50} y={y + 11} size={8} mono weight={700} tone="on">
                {state}
              </Label>
            </Box>
            {FLAG_EVENTS.map((event, c) => {
              const x = COL_X + c * (COL_W + 2);
              const next = LAB_TABLE[state][event];
              const hit = last && last.event === event && state === from;
              const tone: Tone | undefined = hit ? (last.accepted ? "block" : "probe") : undefined;
              return (
                <Box key={event} x={x} y={y} w={COL_W} h={22} tone={tone}>
                  <Label x={x + COL_W / 2} y={y + 11} size={7.5} mono tone={next ? "on" : "idle"}>
                    {next ?? (hit ? copy.rejected : "")}
                  </Label>
                </Box>
              );
            })}
          </g>
        );
      })}
      {last ? (
        <Label
          x={12}
          y={162}
          anchor="start"
          size={9}
          mono
          weight={600}
          tone={last.accepted ? "on" : "probe"}
        >
          {last.accepted ? copy.moved(from, last.after) : copy.stayed(last.event, last.after)}
        </Label>
      ) : null}
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.tableSummary(run.violations, run.sequences)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: what a new state has to reach ---------- */

function PlaceColumn({
  x,
  w,
  head,
  places,
  lit,
  copy,
}: {
  readonly x: number;
  readonly w: number;
  readonly head: string;
  readonly places: ReturnType<typeof placesOf>;
  readonly lit: number;
  readonly copy: Copy;
}) {
  return (
    <g>
      <Label x={x} y={12} anchor="start" size={9} weight={700} tone="on">
        {head}
      </Label>
      {places.map((place, index) => {
        const y = 24 + index * 26;
        const on = index < lit;
        const tone: Tone | undefined = on ? (place.flagged ? "probe" : "fail") : undefined;
        return (
          <Box key={place.name} x={x} y={y} w={w} h={22} tone={tone}>
            <Label x={x + 6} y={y + 11} anchor="start" size={7.5} mono tone="on">
              {place.name}
            </Label>
            {on ? (
              <Label x={x + w - 6} y={y + 11} anchor="end" size={7.5} weight={700} tone={tone}>
                {place.flagged ? copy.flagged : place.isNew ? copy.added : copy.missed}
              </Label>
            ) : null}
          </Box>
        );
      })}
    </g>
  );
}

function AddStateScene({ copy, share, ended }: SceneProps) {
  const flags = placesOf("flags");
  const table = placesOf("table");
  const lit = arrived(flags.length, share);
  const hits = (places: typeof flags) => places.filter((place) => place.flagged).length;
  const height = 246;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <PlaceColumn x={12} w={160} head={copy.flagsColumn} places={flags} lit={lit} copy={copy} />
      <PlaceColumn x={182} w={160} head={copy.tableColumn} places={table} lit={lit} copy={copy} />
      {lit >= table.length ? (
        <Label x={182} y={150} anchor="start" size={8.5} mono weight={600} tone="probe">
          {copy.tsc(RECORDED.tscConstonly.code)}
        </Label>
      ) : null}
      {ended ? (
        <Summary
          y={height - 12}
          size={10.5}
          tone="probe"
          text={copy.lintSummary(hits(flags), flags.length, hits(table), table.length)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: one object per state ---------- */

function ObjectsScene({ copy, share, ended }: SceneProps) {
  const steps = replayMachine(HAPPY);
  const shown = arrived(steps.length, share);
  const current = shown === 0 ? "created" : (steps[shown - 1]?.after ?? "created");
  const height = 214;
  const boxAt = (index: number) => ({
    x: 12 + (index % 3) * 112,
    y: 62 + Math.floor(index / 3) * 64,
  });
  const currentIndex = STATUSES.findIndex((status) => status === current);
  const target = boxAt(currentIndex);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={130} y={6} w={92} h={26} role="client">
        <Label x={176} y={19} size={9} mono weight={700} tone="on">
          {copy.context}
        </Label>
      </Box>
      <Lane
        points={
          target.y < 100
            ? [
                [176, 32],
                [176, 50],
                [target.x + 52, 50],
                [target.x + 52, target.y],
              ]
            : [
                [176, 32],
                [176, 50],
                [120, 50],
                [120, 117],
                [target.x + 52, 117],
                [target.x + 52, target.y],
              ]
        }
        tone="block"
        weight={1.4}
      />
      {shown > 0 ? (
        <Label x={WIDTH - 10} y={19} anchor="end" size={8.5} mono weight={700} tone="block">
          {steps[shown - 1]?.event}
        </Label>
      ) : null}
      {STATUSES.map((status, index) => {
        const { x, y } = boxAt(index);
        const accepts = MACHINE_EVENTS.filter((event) => nextStatus(status, event));
        const isCurrent = status === current;
        return (
          <Box
            key={status}
            x={x}
            y={y}
            w={104}
            h={46}
            role="gate"
            tone={isCurrent ? "block" : undefined}
          >
            <Label x={x + 52} y={y + 13} size={8.5} mono weight={700} tone="on">
              {status}
            </Label>
            <Label x={x + 52} y={y + 32} size={7.5} mono tone={accepts.length ? "on" : "idle"}>
              {accepts.length ? accepts.join(", ") : copy.none}
            </Label>
          </Box>
        );
      })}
      {ended ? <Summary y={height - 12} size={10} tone="on" text={copy.objectsSummary} /> : null}
    </Diagram>
  );
}
