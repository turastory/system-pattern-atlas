import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/observer/copy";
import {
  ADDED,
  DEPENDENTS,
  LISTENERS,
  RECORDED,
} from "@/entities/pattern/catalog/observer/recordedRuns";
import {
  summaryOf,
  touchedFiles,
  type SceneId,
} from "@/entities/pattern/catalog/observer/simulation";
import { CHANGE_AT, litCount, rowY } from "@/entities/pattern/catalog/observer/stage";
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
export function ObserverScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "direct":
      return <DirectScene {...props} />;
    case "addDirect":
      return <AddDirectScene {...props} />;
    case "observer":
      return <SubscribeScene {...props} />;
    case "lapsed":
      return <LapsedScene {...props} />;
    case "slow":
      return <SlowScene {...props} />;
    case "throws":
      return <ThrowsScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  role = "worker",
  tone,
  dashed = false,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly dashed?: boolean;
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
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      {children}
    </g>
  );
}

function NamedBox({
  x,
  y,
  w,
  h = 22,
  name,
  role,
  tone,
  size = 8.5,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h?: number;
  readonly name: string;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly size?: number;
}) {
  return (
    <Box x={x} y={y} w={w} h={h} role={role} tone={tone}>
      <Label x={x + w / 2} y={y + h / 2} size={size} mono tone="on">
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

/** A file with the lines a change added and removed; red when touched, blue when not. */
function FileCell({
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
  const changed = diff.added + diff.removed > 0;
  const tone: Tone | undefined = lit ? (changed ? "fail" : "probe") : undefined;
  return (
    <Box x={x} y={y} w={w} h={22} tone={tone}>
      <Label x={x + 6} y={y + 11} anchor="start" size={8} mono tone="on">
        {name}
      </Label>
      {lit ? (
        <Label
          x={x + w - 6}
          y={y + 11}
          anchor="end"
          size={8}
          mono
          weight={700}
          tone={changed ? "fail" : "probe"}
        >
          {`+${diff.added} -${diff.removed}`}
        </Label>
      ) : null}
    </Box>
  );
}

/** The subject on the left: orders with its Place method. */
function SubjectBox({
  copy,
  y,
  tone,
}: {
  readonly copy: Copy;
  readonly y: number;
  readonly tone?: Tone;
}) {
  return (
    <Box x={12} y={y} w={96} h={48} role="service" tone={tone}>
      <Label x={60} y={y + 17} size={9.5} mono weight={700} tone="on">
        {copy.subject}
      </Label>
      <Label x={60} y={y + 33} size={8.5} mono tone="on">
        {copy.place}
      </Label>
    </Box>
  );
}

/* ---------- Chapter 1: orders calls every dependent ---------- */

function DirectScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(DEPENDENTS.length, share);
  const { directBefore } = RECORDED.shape;
  const height = 176;
  const [top, bottom] = [24, 144];
  const mid = (top + bottom) / 2;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH - 10} y={12} anchor="end" size={9.5} weight={600} tone="on">
        {copy.dependents}
      </Label>
      {DEPENDENTS.map((name, index) => (
        <Lane
          key={name}
          points={[
            [108, mid],
            [250, rowY(index, DEPENDENTS.length, top, bottom)],
          ]}
          tone={index < lit ? "block" : "idle"}
          weight={index < lit ? 1.4 : 0.8}
        />
      ))}
      <SubjectBox copy={copy} y={mid - 24} tone={lit > 0 ? "block" : undefined} />
      {DEPENDENTS.map((name, index) => (
        <NamedBox
          key={name}
          x={250}
          y={rowY(index, DEPENDENTS.length, top, bottom) - 11}
          w={92}
          name={name}
          role="worker"
          tone={index < lit ? "block" : undefined}
        />
      ))}
      {ended ? (
        <Summary
          y={height - 12}
          tone="block"
          text={copy.directSummary(directBefore.deps.length, directBefore.calls)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a fourth dependent edits orders ---------- */

function AddDirectScene({ copy, share, ended }: SceneProps) {
  const files = touchedFiles("direct");
  const lit = litCount(files.length, share);
  const added = share >= CHANGE_AT;
  const summary = summaryOf("direct");
  const all = added ? [...DEPENDENTS, ADDED] : [...DEPENDENTS];
  const ordersLit = files.some((file, index) => index < lit && file.file.startsWith("orders/"));
  const height = 214;
  const [top, bottom] = [24, 128];
  const mid = (top + bottom) / 2;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH - 10} y={12} anchor="end" size={9.5} weight={600} tone="on">
        {copy.dependents}
      </Label>
      {all.map((name, index) => (
        <Lane
          key={name}
          points={[
            [108, mid],
            [250, rowY(index, DEPENDENTS.length + 1, top, bottom)],
          ]}
          tone={name === ADDED ? "fail" : "idle"}
          weight={name === ADDED ? 1.4 : 0.8}
        />
      ))}
      <SubjectBox copy={copy} y={mid - 24} tone={ordersLit ? "fail" : undefined} />
      {all.map((name, index) => (
        <NamedBox
          key={name}
          x={250}
          y={rowY(index, DEPENDENTS.length + 1, top, bottom) - 11}
          w={92}
          name={name}
          role="worker"
          tone={name === ADDED ? "fail" : undefined}
        />
      ))}
      {files.map((file, index) => (
        <FileCell
          key={file.file}
          x={12 + index * 112}
          y={142}
          w={106}
          name={file.file.split("/").at(-1) ?? file.file}
          diff={file}
          lit={index < lit}
        />
      ))}
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.addSummary(summary.existingFiles, summary.ordersFiles)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: subscribers register themselves ---------- */

function SubscribeScene({ copy, share, ended }: SceneProps) {
  const added = share >= CHANGE_AT;
  const all = added ? [...DEPENDENTS, ADDED] : [...DEPENDENTS];
  const lit = litCount(2, share);
  const summary = summaryOf("observer");
  const { depguard } = RECORDED;
  const height = 240;
  const [top, bottom] = [24, 128];
  const listY = (index: number) => 52 + index * 18;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH - 10} y={12} anchor="end" size={9.5} weight={600} tone="on">
        {copy.subscribers}
      </Label>
      {all.map((name, index) => (
        <Lane
          key={name}
          points={[
            [250, rowY(index, DEPENDENTS.length + 1, top, bottom)],
            [134, listY(index)],
          ]}
          tone={name === ADDED ? "probe" : "idle"}
          weight={name === ADDED ? 1.4 : 0.8}
        />
      ))}
      <Box x={12} y={18} w={120} h={110} role="service" tone={lit > 0 ? "probe" : undefined}>
        <Label x={72} y={32} size={9.5} mono weight={700} tone="on">
          {`${copy.subject} ${copy.place}`}
        </Label>
        {all.map((name, index) => (
          <Label key={name} x={26} y={listY(index)} anchor="start" size={8.5} mono tone="on">
            {`[${index}] ${name}`}
          </Label>
        ))}
      </Box>
      {all.map((name, index) => (
        <NamedBox
          key={name}
          x={250}
          y={rowY(index, DEPENDENTS.length + 1, top, bottom) - 11}
          w={92}
          name={name}
          role="worker"
          tone={name === ADDED ? "probe" : undefined}
        />
      ))}
      <FileCell
        x={12}
        y={146}
        w={160}
        name="cmd/app/main.go"
        diff={touchedFiles("observer")[0] ?? { added: 0, removed: 0 }}
        lit={lit > 0}
      />
      <FileCell
        x={182}
        y={146}
        w={160}
        name="orders/orders.go"
        diff={{ added: 0, removed: 0 }}
        lit={lit > 1}
      />
      {ended ? (
        <g>
          <Label x={WIDTH - 10} y={height - 34} anchor="end" size={9.5} mono tone="on">
            {copy.depguard(depguard.directAfter, depguard.observerAfter)}
          </Label>
          <Summary
            y={height - 12}
            tone="probe"
            text={copy.observerSummary(summary.ordersFiles, summary.added)}
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: listeners nobody removed ---------- */

const TRACK_X = 120;
const TRACK_W = WIDTH - 10 - TRACK_X;

function LapsedScene({ copy, share, ended }: SceneProps) {
  const { lapsed } = RECORDED;
  const progress = share < CHANGE_AT ? 0 : Math.min(1, (share - CHANGE_AT) / (0.8 - CHANGE_AT));
  const mounts = Math.round(progress * lapsed.mounts);
  const rows = [
    {
      key: "forgotten",
      label: copy.forgottenRow,
      y: 58,
      listeners: Math.round((mounts / lapsed.mounts) * lapsed.forgotten.listeners),
      run: lapsed.forgotten,
      tone: "fail" as Tone,
    },
    {
      key: "off",
      label: copy.offRow,
      y: 122,
      listeners: lapsed.off.listeners,
      run: lapsed.off,
      tone: "probe" as Tone,
    },
  ];
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9.5} mono weight={600} tone="on">
        {copy.mounts(mounts)}
      </Label>
      {rows.map((row) => (
        <g key={row.key}>
          <Label x={12} y={row.y + 6} anchor="start" size={9} weight={600} tone="on">
            {row.label}
          </Label>
          <rect
            x={TRACK_X}
            y={row.y}
            width={TRACK_W}
            height={12}
            rx={3}
            fill={ROLE_FILL.worker}
            stroke={INK}
            strokeWidth={0.8}
          />
          {row.listeners > 0 ? (
            <rect
              x={TRACK_X}
              y={row.y}
              width={(TRACK_W * row.listeners) / lapsed.mounts}
              height={12}
              rx={3}
              fill={toneColor(row.tone)}
              fillOpacity={0.5}
            />
          ) : null}
          {row.run.warnings > 0 && row.listeners >= row.run.warnedAt ? (
            <Label
              x={TRACK_X}
              y={row.y - 10}
              anchor="start"
              size={8}
              mono
              weight={600}
              tone="block"
            >
              {copy.warning(row.run.warnedAt)}
            </Label>
          ) : null}
          {mounts > 0 ? (
            <Label
              x={WIDTH - 10}
              y={row.y + 26}
              anchor="end"
              size={9}
              mono
              weight={700}
              tone={row.tone}
            >
              {copy.listeners(row.listeners)}
            </Label>
          ) : null}
          {ended ? (
            <Label x={TRACK_X} y={row.y + 26} anchor="start" size={9} mono tone={row.tone}>
              {copy.heap(row.run.heapGrowthMib.toFixed(1))}
            </Label>
          ) : null}
        </g>
      ))}
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.lapsedSummary(lapsed.forgotten.listeners, lapsed.off.listeners)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: a slow listener holds emit() ---------- */

interface Segment {
  readonly name: string;
  readonly x: number;
  readonly w: number;
  readonly tone?: Tone;
  readonly dashed?: boolean;
}

function SlowRow({
  label,
  y,
  segments,
  callerX,
  callerLabel,
  shown,
  emitLabel,
}: {
  readonly label: string;
  readonly y: number;
  readonly segments: readonly Segment[];
  readonly callerX: number;
  readonly callerLabel: string;
  readonly shown: number;
  readonly emitLabel?: string;
}) {
  // Segments and the caller mark appear in run order; the caller is shown at index callerAt.
  const callerAt = segments.findIndex((segment) => segment.x > callerX);
  const callerIndex = callerAt === -1 ? segments.length : callerAt;
  return (
    <g>
      <Label x={12} y={y - 12} anchor="start" size={9} weight={600} tone="on">
        {label}
      </Label>
      {segments.map((segment, index) => {
        const order = index < callerIndex ? index : index + 1;
        if (order >= shown) return null;
        return (
          <Box
            key={segment.name}
            x={segment.x}
            y={y}
            w={segment.w}
            h={22}
            role="worker"
            tone={segment.tone}
            dashed={segment.dashed}
          >
            <Label x={segment.x + segment.w / 2} y={y + 11} size={8} mono tone="on">
              {segment.name}
            </Label>
          </Box>
        );
      })}
      {callerIndex < shown ? (
        <g>
          <line x1={callerX} y1={y - 4} x2={callerX} y2={y + 26} stroke={INK} strokeWidth={1.5} />
          <Label x={callerX + 4} y={y + 34} anchor="start" size={8} mono weight={700} tone="on">
            {callerLabel}
          </Label>
        </g>
      ) : null}
      {emitLabel ? (
        <Label x={WIDTH - 10} y={y + 52} anchor="end" size={9} mono weight={700} tone="on">
          {emitLabel}
        </Label>
      ) : null}
    </g>
  );
}

function SlowScene({ copy, share, ended }: SceneProps) {
  const { slow } = RECORDED;
  const shown = litCount(4, share);
  const height = 206;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <SlowRow
        label={copy.syncRow}
        y={30}
        shown={shown}
        callerX={290}
        callerLabel={copy.caller}
        segments={[
          { name: "email", x: 12, w: 44 },
          { name: `report ${slow.workMs} ms`, x: 56, w: 180, tone: "fail" },
          { name: "loyalty", x: 236, w: 48 },
        ]}
        emitLabel={ended ? copy.emitMs(slow.sync.emitMs.toFixed(2)) : undefined}
      />
      <SlowRow
        label={copy.deferredRow}
        y={110}
        shown={shown}
        callerX={110}
        callerLabel={copy.caller}
        segments={[
          { name: "email", x: 12, w: 44 },
          { name: "loyalty", x: 56, w: 48 },
          { name: `report ${slow.workMs} ms`, x: 156, w: 180, tone: "block", dashed: true },
        ]}
        emitLabel={ended ? copy.emitMs(slow.deferred.emitMs.toFixed(2)) : undefined}
      />
      {ended ? (
        <Summary
          y={height - 12}
          tone="fail"
          text={copy.slowSummary(slow.sync.emitMs.toFixed(2), slow.deferred.emitMs.toFixed(2))}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: a listener throws ---------- */

function ThrowsScene({ copy, share, ended }: SceneProps) {
  const { throws } = RECORDED;
  const lit = litCount(LISTENERS.length, share);
  const rows = [
    {
      label: copy.eventEmitterRow,
      called: throws.eventEmitter.called as readonly string[],
      result: copy.toCaller,
      tone: "fail" as Tone,
    },
    {
      label: copy.eventTargetRow,
      called: throws.eventTarget.called as readonly string[],
      result: copy.uncaught,
      tone: "block" as Tone,
    },
    {
      label: copy.subjectRow,
      called: throws.subject.called as readonly string[],
      result: copy.collected(throws.subject.errors),
      tone: "probe" as Tone,
    },
  ];
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, r) => {
        const y = 28 + r * 56;
        return (
          <g key={row.label}>
            <Label x={12} y={y - 10} anchor="start" size={9} mono weight={700} tone="on">
              {row.label}
            </Label>
            {lit >= LISTENERS.length ? (
              <Label
                x={WIDTH - 10}
                y={y - 10}
                anchor="end"
                size={8.5}
                mono
                weight={600}
                tone={row.tone}
              >
                {row.result}
              </Label>
            ) : null}
            {LISTENERS.map((name, index) => {
              const on = index < lit;
              const called = row.called.includes(name);
              const threw = name === "analytics";
              const tone: Tone | undefined = !on
                ? undefined
                : threw
                  ? "fail"
                  : called
                    ? "probe"
                    : "idle";
              const x = 12 + index * 112;
              return (
                <Box
                  key={name}
                  x={x}
                  y={y}
                  w={106}
                  h={22}
                  tone={tone === "idle" ? undefined : tone}
                  dashed={on && !called}
                >
                  <Label x={x + 6} y={y + 11} anchor="start" size={8} mono tone="on">
                    {name}
                  </Label>
                  {on && (threw || !called) ? (
                    <Label
                      x={x + 100}
                      y={y + 11}
                      anchor="end"
                      size={7.5}
                      mono
                      weight={700}
                      tone={threw ? "fail" : "idle"}
                    >
                      {threw ? copy.threw : copy.skipped}
                    </Label>
                  ) : null}
                </Box>
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 12}
          tone="probe"
          text={copy.throwsSummary(
            throws.eventEmitter.called.length,
            throws.eventTarget.called.length,
            throws.subject.called.length,
          )}
        />
      ) : null}
    </Diagram>
  );
}
