import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/strategy/copy";
import { POLICIES, RECORDED, SWITCH_FUNCS } from "@/entities/pattern/catalog/strategy/recordedRuns";
import { baseName, summaryOf, type SceneId } from "@/entities/pattern/catalog/strategy/simulation";
import { CHANGE_AT, editTone, litCount } from "@/entities/pattern/catalog/strategy/stage";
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
export function StrategyScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "switch":
      return <SwitchScene {...props} />;
    case "addSwitch":
      return <AddSwitchScene {...props} />;
    case "strategy":
      return <StrategyTypesScene {...props} />;
    case "registry":
      return <RegistryScene {...props} />;
    case "bench":
      return <BenchScene {...props} />;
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
  size = 11.5,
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

/** A file with the lines the change added and removed, lit once the change reaches it. */
function DiffCell({
  x,
  y,
  w,
  name,
  added,
  removed,
  isNew,
  lit,
  newLabel,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly added: number;
  readonly removed: number;
  readonly isNew: boolean;
  readonly lit: boolean;
  readonly newLabel: string;
}) {
  const tone = editTone(!isNew, lit);
  return (
    <Box x={x} y={y} w={w} h={22} tone={tone}>
      <Label x={x + 6} y={y + 11} anchor="start" size={8} mono tone="on">
        {name}
      </Label>
      {lit ? (
        <Label x={x + w - 6} y={y + 11} anchor="end" size={8} mono weight={700} tone={tone}>
          {isNew ? `${newLabel} +${added}` : `+${added} -${removed}`}
        </Label>
      ) : null}
    </Box>
  );
}

/* ---------- Chapter 1: three functions switch on the name ---------- */

const FUNC_X = 150;
const FUNC_W = 192;
const funcY = (index: number) => 14 + index * 54;

function SwitchFunctions({
  lit,
  added,
  tone,
}: {
  readonly lit: number;
  readonly added: boolean;
  readonly tone: Tone;
}) {
  const cases = added ? POLICIES : POLICIES.slice(0, 2);
  return (
    <g>
      {SWITCH_FUNCS.map((name, index) => {
        const y = funcY(index);
        const on = index < lit;
        return (
          <Box key={name} x={FUNC_X} y={y} w={FUNC_W} h={42} tone={on ? tone : undefined}>
            <Label x={FUNC_X + 8} y={y + 11} anchor="start" size={9} mono weight={700} tone="on">
              {`${name}()`}
            </Label>
            {cases.map((policy, c) => (
              <Label
                key={policy}
                x={FUNC_X + 8 + c * 62}
                y={y + 29}
                anchor="start"
                size={7.5}
                mono
                tone={policy === "exponential" && on ? "fail" : "on"}
              >
                {policy}
              </Label>
            ))}
          </Box>
        );
      })}
    </g>
  );
}

function SwitchScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(SWITCH_FUNCS.length, share);
  const { switchBefore } = RECORDED.shape;
  const height = 210;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {SWITCH_FUNCS.map((name, index) => (
        <Lane
          key={name}
          points={[
            [96, 82],
            [FUNC_X, funcY(index) + 21],
          ]}
          tone={index < lit ? "block" : "idle"}
          weight={index < lit ? 1.4 : 0.8}
        />
      ))}
      <NamedBox x={12} y={70} w={84} name={copy.config} role="store" />
      <SwitchFunctions lit={lit} added={false} tone="block" />
      {ended ? (
        <Summary
          y={height - 14}
          tone="block"
          text={copy.switchSummary(switchBefore.switches, switchBefore.cases)}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: the new policy reaches every switch ---------- */

const CODE_ROWS = ["config", "delay", "validate", "describe"] as const;

function AddSwitchScene({ copy, share, ended }: SceneProps) {
  const diffs = RECORDED.change.switch;
  const lit = litCount(diffs.length, share);
  const summary = summaryOf("switch");
  const height = 232;
  const cellOf = (file: string) => {
    const index = diffs.findIndex((diff) => diff.file === file);
    return { diff: diffs[index], lit: index >= 0 && index < lit };
  };
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <NamedBox
        x={12}
        y={10}
        w={150}
        name={copy.added}
        role="client"
        tone={share >= CHANGE_AT ? "block" : undefined}
      />
      {CODE_ROWS.map((row, index) => {
        const y = 48 + index * 30;
        const code = cellOf(`backoff/${row}.go`);
        const test = cellOf(`backoff/${row}_test.go`);
        return (
          <g key={row}>
            {code.diff ? (
              <DiffCell
                x={12}
                y={y}
                w={160}
                name={baseName(code.diff.file)}
                added={code.diff.added}
                removed={code.diff.removed}
                isNew={false}
                lit={code.lit}
                newLabel={copy.newFile}
              />
            ) : null}
            {test.diff ? (
              <DiffCell
                x={180}
                y={y}
                w={162}
                name={baseName(test.diff.file)}
                added={test.diff.added}
                removed={test.diff.removed}
                isNew={false}
                lit={test.lit}
                newLabel={copy.newFile}
              />
            ) : null}
          </g>
        );
      })}
      {ended ? (
        <g>
          <Label x={WIDTH - 10} y={height - 34} anchor="end" size={9.5} mono tone="on">
            {copy.lines(summary.added, summary.removed)}
          </Label>
          <Summary
            y={height - 14}
            tone="fail"
            text={copy.switchChange(
              summary.existingFiles,
              summary.existingCode,
              summary.existingTests,
            )}
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: one type per policy behind an interface ---------- */

function StrategyTypesScene({ copy, share, ended }: SceneProps) {
  const diffs = RECORDED.change.strategy;
  const lit = litCount(diffs.length, share);
  const arrived = share >= CHANGE_AT;
  const summary = summaryOf("strategy");
  const height = 232;
  const typeY = (index: number) => 8 + index * 30;
  const shown = arrived ? POLICIES : POLICIES.slice(0, 2);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Lane
        points={[
          [92, 50],
          [134, 50],
        ]}
        tone="on"
        weight={1.2}
      />
      {shown.map((policy, index) => (
        <Lane
          key={policy}
          points={[
            [206, 50],
            [246, typeY(index) + 12],
          ]}
          tone={policy === "exponential" ? "probe" : "idle"}
          weight={1}
          arrow={false}
        />
      ))}
      <NamedBox x={12} y={38} w={80} name={copy.context} role="client" />
      <NamedBox x={134} y={38} w={72} name={copy.iface} role="gate" />
      {shown.map((policy, index) => (
        <NamedBox
          key={policy}
          x={246}
          y={typeY(index)}
          w={96}
          name={policy}
          role="service"
          tone={policy === "exponential" ? "probe" : undefined}
        />
      ))}
      {diffs.map((diff, index) => (
        <DiffCell
          key={diff.file}
          x={12}
          y={108 + index * 28}
          w={330}
          name={diff.file}
          added={diff.added}
          removed={diff.removed}
          isNew={diff.isNew}
          lit={index < lit}
          newLabel={copy.newFile}
        />
      ))}
      {ended ? (
        <g>
          <Label x={WIDTH - 10} y={height - 34} anchor="end" size={9.5} mono tone="on">
            {copy.lines(summary.added, summary.removed)}
          </Label>
          <Summary
            y={height - 14}
            tone="probe"
            text={copy.strategyChange(summary.existingFiles, summary.newFiles)}
          />
        </g>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: the config names the strategy ---------- */

function RegistryScene({ copy, share, ended }: SceneProps) {
  const step = litCount(5, share);
  const { grpc } = RECORDED;
  const height = 236;
  const rowY = (index: number) => 18 + index * 20;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={8} anchor="start" size={8.5} weight={600} tone="on">
        {copy.lab}
      </Label>
      <NamedBox x={12} y={36} w={112} name="policy: exponential" role="store" size={8} />
      <Lane
        points={[
          [124, 48],
          [150, 48],
        ]}
        tone={step >= 1 ? "on" : "idle"}
        weight={1.2}
      />
      <Box x={150} y={12} w={110} h={68} role="gate">
        {POLICIES.map((policy, index) => (
          <Label
            key={policy}
            x={160}
            y={rowY(index) + 8}
            anchor="start"
            size={8}
            mono
            weight={policy === "exponential" && step >= 1 ? 700 : 400}
            tone={policy === "exponential" && step >= 1 ? "probe" : "on"}
          >
            {policy}
          </Label>
        ))}
      </Box>
      <Label x={205} y={90} size={8} tone="on">
        {copy.registry}
      </Label>
      <Lane
        points={[
          [260, 48],
          [280, 48],
        ]}
        tone={step >= 2 ? "probe" : "idle"}
        weight={1.2}
      />
      {step >= 2 ? <NamedBox x={280} y={36} w={62} name="x2" role="service" tone="probe" /> : null}

      <Label x={12} y={112} anchor="start" size={8.5} weight={600} tone="on">
        {copy.grpc}
      </Label>
      <NamedBox
        x={12}
        y={124}
        w={150}
        name="least_request_experimental"
        size={7.5}
        tone={step >= 3 ? "block" : undefined}
      />
      {step >= 3 ? (
        <Label x={87} y={158} size={7.5} tone="block">
          {copy.notRegistered}
        </Label>
      ) : null}
      <NamedBox
        x={170}
        y={124}
        w={80}
        name="round_robin"
        size={7.5}
        tone={step >= 4 ? "probe" : undefined}
      />
      {step >= 4 ? (
        <g>
          <Label x={210} y={158} size={7.5} tone="probe">
            {copy.picked}
          </Label>
          <Label x={WIDTH - 10} y={136} anchor="end" size={8} weight={700} tone="probe">
            {grpc.pageConfig === "ok" ? copy.accepted : copy.rejected}
          </Label>
        </g>
      ) : null}
      <NamedBox
        x={12}
        y={172}
        w={150}
        name="decorrelated_jitter"
        size={7.5}
        tone={step >= 5 ? "fail" : undefined}
      />
      {step >= 5 ? (
        <Label x={WIDTH - 10} y={184} anchor="end" size={8} weight={700} tone="fail">
          {copy.rejected}
        </Label>
      ) : null}
      {ended ? (
        <Summary y={height - 14} size={10} tone="probe" text={copy.registrySummary} />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: the cost of each call ---------- */

const BENCH_ROWS = ["switch", "interface", "func"] as const;
const BAR_X = 96;
const BAR_W = 190;
const SCALE_NS = 3;

function BenchScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(BENCH_ROWS.length, share);
  const height = 186;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={14} anchor="start" size={9} weight={600} tone="on">
        {copy.perCall}
      </Label>
      {BENCH_ROWS.map((row, index) => {
        const y = 36 + index * 40;
        const result = RECORDED.bench[row];
        const on = index < lit;
        const width = on ? (result.medianNs / SCALE_NS) * BAR_W : 0;
        const tone: Tone = row === "switch" ? "block" : "probe";
        return (
          <g key={row}>
            <Label x={12} y={y + 9} anchor="start" size={9} mono weight={600} tone="on">
              {copy.names[row]}
            </Label>
            <rect x={BAR_X} y={y} width={BAR_W} height={18} rx={3} fill={ROLE_FILL.worker} />
            <rect x={BAR_X} y={y} width={width} height={18} rx={3} fill={toneColor(tone)} />
            {on ? (
              <g>
                <Label
                  x={BAR_X + BAR_W + 6}
                  y={y + 9}
                  anchor="start"
                  size={9}
                  mono
                  weight={700}
                  tone={tone}
                >
                  {`${result.medianNs.toFixed(2)} ns`}
                </Label>
                <Label x={BAR_X} y={y + 28} anchor="start" size={7.5} mono tone="on">
                  {copy.allocs(result.allocs)}
                </Label>
              </g>
            ) : null}
          </g>
        );
      })}
      {ended ? <Summary y={height - 12} size={10} tone="on" text={copy.benchSummary} /> : null}
    </Diagram>
  );
}
