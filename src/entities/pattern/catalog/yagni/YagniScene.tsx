import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/yagni/copy";
import {
  PLUGIN_KEPT,
  RECORDED,
  type Change,
  type Variant,
} from "@/entities/pattern/catalog/yagni/recordedRuns";
import {
  carried,
  IDEAS,
  summaryOf,
  type IdeaResult,
  type SceneId,
} from "@/entities/pattern/catalog/yagni/simulation";
import { CHANGE_AT, litCount } from "@/entities/pattern/catalog/yagni/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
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
export function YagniScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "build":
      return <BuildScene {...props} />;
    case "odds":
      return <OddsScene {...props} />;
    case "stream":
      return <ChangeScene {...props} change="stream" />;
    case "json":
      return <ChangeScene {...props} change="json" />;
    case "deadcode":
      return <DeadcodeScene {...props} />;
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
        rx={4}
        fill={state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.16 : 1}
        stroke={state ? toneColor(tone) : INK}
        strokeWidth={state ? 1.4 : 1}
      />
      {children}
    </g>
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

const VARIANT_TONE: Record<Variant, Tone> = { simple: "probe", plugin: "block" };

/* ---------- Chapter 1: what the plugin design carries ---------- */

function BuildScene({ copy, share, ended }: SceneProps) {
  const { simple, plugin } = RECORDED.shape;
  const rows = [
    { label: copy.rows.codeLines, simple: simple.codeLines, plugin: plugin.codeLines },
    { label: copy.rows.testLines, simple: simple.testLines, plugin: plugin.testLines },
    { label: copy.rows.tests, simple: simple.tests, plugin: plugin.tests },
    { label: copy.rows.exported, simple: simple.exported, plugin: plugin.exported },
  ];
  const grow = Math.min(1, Math.max(0, (share - CHANGE_AT) / 0.6));
  const extra = carried();
  const height = 224;
  const barX = 96;
  const barMax = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {(["simple", "plugin"] as const).map((variant, index) => (
        <g key={variant}>
          <rect
            x={barX + index * 80}
            y={8}
            width={10}
            height={10}
            rx={2}
            fill={toneColor(VARIANT_TONE[variant])}
            fillOpacity={0.5}
          />
          <Label x={barX + 16 + index * 80} y={13} anchor="start" size={9} mono tone="on">
            {copy[variant]}
          </Label>
        </g>
      ))}
      {rows.map((row, index) => {
        const y = 32 + index * 42;
        const max = Math.max(row.simple, row.plugin);
        return (
          <g key={row.label}>
            <Label x={12} y={y + 13} anchor="start" size={9} weight={600} tone="on">
              {row.label}
            </Label>
            {(["simple", "plugin"] as const).map((variant, bar) => {
              const value = row[variant];
              const w = Math.max(2, (barMax * value * grow) / max);
              return (
                <g key={variant}>
                  <rect
                    x={barX}
                    y={y + bar * 14}
                    width={w}
                    height={11}
                    rx={2}
                    fill={toneColor(VARIANT_TONE[variant])}
                    fillOpacity={0.45}
                    stroke={toneColor(VARIANT_TONE[variant])}
                    strokeWidth={0.8}
                  />
                  {grow >= 1 ? (
                    <Label
                      x={barX + w + 6}
                      y={y + bar * 14 + 6}
                      anchor="start"
                      size={8.5}
                      mono
                      weight={700}
                      tone={VARIANT_TONE[variant]}
                    >
                      {value}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <Summary y={height - 10} tone="block" text={copy.buildSummary(extra.code, extra.test)} />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: most presumed ideas don't pay off ---------- */

const IDEA_TONE: Record<IdeaResult, Tone> = { improve: "probe", flat: "idle", hurt: "fail" };

function OddsScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(IDEAS.length, share);
  const count = (result: IdeaResult) => IDEAS.filter((idea) => idea === result).length;
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH / 2} y={16} size={9.5} weight={600} tone="on">
        {copy.ideas}
      </Label>
      {IDEAS.map((idea, index) => {
        const x = 30 + index * 34;
        const on = index < lit;
        const tone = IDEA_TONE[idea];
        return (
          <g key={index}>
            <rect
              x={x}
              y={34}
              width={26}
              height={40}
              rx={4}
              fill={on ? toneColor(tone) : ROLE_FILL.worker}
              fillOpacity={on ? 0.3 : 1}
              stroke={on ? toneColor(tone) : INK}
              strokeWidth={on ? 1.4 : 0.8}
            />
          </g>
        );
      })}
      {(["improve", "flat", "hurt"] as const).map((result, index) => (
        <g key={result}>
          <rect
            x={60 + index * 90}
            y={92}
            width={10}
            height={10}
            rx={2}
            fill={toneColor(IDEA_TONE[result])}
            fillOpacity={0.4}
            stroke={toneColor(IDEA_TONE[result])}
          />
          <Label x={76 + index * 90} y={97} anchor="start" size={9} tone="on">
            {copy.idea[result]}
          </Label>
        </g>
      ))}
      {ended ? (
        <g>
          <Label x={WIDTH / 2} y={124} size={9} mono tone="on">
            {copy.ideasCount(count("improve"), count("flat"), count("hurt"))}
          </Label>
          <Summary y={height - 12} tone="fail" text={copy.ideasSummary} />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 3 and 4: one change in both designs ---------- */

const short = (file: string) => file.split("/").at(-1) ?? file;

function ChangeColumn({
  copy,
  x,
  variant,
  change,
  lit,
}: {
  readonly copy: Copy;
  readonly x: number;
  readonly variant: Variant;
  readonly change: Change;
  readonly lit: number;
}) {
  const { files } = RECORDED.change[change][variant];
  const shape = RECORDED.shape[variant];
  const existing = files.filter((diff) => !("created" in diff && diff.created)).length;
  const untouched = shape.codeFiles + shape.testFiles - existing;
  const w = 156;
  return (
    <g>
      <Label x={x} y={42} anchor="start" size={9.5} mono weight={700} tone={VARIANT_TONE[variant]}>
        {copy[variant]}
      </Label>
      {files.map((diff, index) => {
        const y = 52 + index * 24;
        const on = index < lit;
        const created = "created" in diff && diff.created;
        return (
          <Box key={diff.file} x={x} y={y} w={w} h={20} tone={on ? "fail" : undefined}>
            <Label x={x + 6} y={y + 10} anchor="start" size={8} mono tone="on">
              {short(diff.file)}
            </Label>
            {on ? (
              <Label x={x + w - 6} y={y + 10} anchor="end" size={8} mono weight={700} tone="fail">
                {created ? copy.created : copy.diff(diff.added, diff.removed)}
              </Label>
            ) : null}
          </Box>
        );
      })}
      <Label x={x} y={52 + files.length * 24 + 8} anchor="start" size={8.5} tone="on">
        {copy.untouched(untouched)}
      </Label>
    </g>
  );
}

function ChangeScene({ copy, share, ended, change }: SceneProps & { readonly change: Change }) {
  const lit = litCount(RECORDED.change[change].plugin.files.length, share);
  const simple = summaryOf(change, "simple");
  const plugin = summaryOf(change, "plugin");
  const { simpleJson, pluginJson } = RECORDED.shape;
  const height = 252;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={WIDTH / 2} y={16} size={9.5} weight={700} tone="block">
        {copy.changes[change]}
      </Label>
      <ChangeColumn copy={copy} x={12} variant="simple" change={change} lit={lit} />
      <ChangeColumn copy={copy} x={186} variant="plugin" change={change} lit={lit} />
      {ended ? (
        <g>
          <Label x={90} y={height - 32} size={10} mono weight={700} tone="fail">
            {copy.diff(simple.added, simple.removed)}
          </Label>
          <Label x={264} y={height - 32} size={10} mono weight={700} tone="fail">
            {copy.diff(plugin.added, plugin.removed)}
          </Label>
          <Summary
            y={height - 10}
            tone="block"
            text={
              change === "stream"
                ? copy.streamSummary(simple.touchedCodeLines, plugin.touchedCodeLines)
                : copy.jsonSummary(simpleJson.codeLines, pluginJson.codeLines)
            }
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: what deadcode can see ---------- */

const SIMPLE_FUNCS = ["main", "Monthly", "WriteCSV"] as const;

function Chip({
  x,
  y,
  name,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly tone?: Tone;
}) {
  const w = name.length * 5.4 + 14;
  return (
    <Box x={x} y={y} w={w} h={18} tone={tone}>
      <Label x={x + w / 2} y={y + 9} size={8} mono tone="on">
        {name}
      </Label>
    </Box>
  );
}

/** Lays chips out left to right from `x`, wrapping at the right edge. */
function chipPositions(names: readonly string[], x: number, y: number) {
  let cx = x;
  let cy = y;
  return names.map((name) => {
    const w = name.length * 5.4 + 14;
    if (cx + w > WIDTH - 10) {
      cx = x;
      cy += 24;
    }
    const at = { name, x: cx, y: cy };
    cx += w + 6;
    return at;
  });
}

function DeadcodeScene({ copy, share, ended }: SceneProps) {
  const { deadcode } = RECORDED;
  const simple = chipPositions(SIMPLE_FUNCS, 76, 40);
  const plugin = chipPositions([...PLUGIN_KEPT, ...deadcode.plugin], 76, 92);
  const lit = litCount(simple.length + plugin.length, share);
  const dead = new Set<string>(deadcode.plugin);
  const height = 220;
  const toneOf = (name: string, index: number): Tone | undefined => {
    if (index >= lit) return undefined;
    return dead.has(name) ? "fail" : "probe";
  };
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={16} anchor="start" size={9.5} weight={600} tone="on">
        {copy.deadcode}
      </Label>
      <Label x={12} y={49} anchor="start" size={9.5} mono weight={700} tone="probe">
        {copy.simple}
      </Label>
      {simple.map((chip, index) => (
        <Chip
          key={chip.name}
          x={chip.x}
          y={chip.y}
          name={chip.name}
          tone={toneOf(chip.name, index)}
        />
      ))}
      <Label x={12} y={101} anchor="start" size={9.5} mono weight={700} tone="block">
        {copy.plugin}
      </Label>
      {plugin.map((chip, index) => (
        <Chip
          key={chip.name}
          x={chip.x}
          y={chip.y}
          name={chip.name}
          tone={toneOf(chip.name, simple.length + index)}
        />
      ))}
      {ended ? (
        <g>
          <Label x={12} y={174} anchor="start" size={8.5} tone="on">
            {copy.typesNote}
          </Label>
          <Summary
            y={height - 12}
            tone="fail"
            text={copy.deadSummary(deadcode.simple.length, deadcode.plugin.length)}
          />
        </g>
      ) : null}
    </Diagram>
  );
}
