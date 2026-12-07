import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/fail-fast/copy";
import { LAYERS, RECORDED } from "@/entities/pattern/catalog/fail-fast/recordedRuns";
import {
  COST_SECONDS,
  lazyProgress,
  servingAt,
  type SceneId,
} from "@/entities/pattern/catalog/fail-fast/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, toneColor, type Role, type Tone } from "@/shared/sim/palette";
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
export function FailFastScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "lazy":
      return <LazyScene {...props} />;
    case "startup":
      return <StartupScene {...props} />;
    case "propagate":
      return <PropagateScene {...props} />;
    case "guard":
      return <GuardScene {...props} />;
    case "errcheck":
      return <ErrcheckScene {...props} />;
    case "optional":
      return <OptionalScene {...props} />;
  }
}

function Box({
  x,
  y,
  w,
  h,
  role = "service",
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
        strokeOpacity={tone === "idle" ? 0.35 : 1}
      />
      {children}
    </g>
  );
}

function NamedBox(props: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly role?: Role;
  readonly tone?: Tone;
}) {
  const { x, y, w, name } = props;
  return (
    <Box {...props} h={24}>
      <Label x={x + w / 2} y={y + 12} size={8.5} mono tone={props.tone === "idle" ? "idle" : "on"}>
        {name}
      </Label>
    </Box>
  );
}

function Summary({
  text,
  tone,
  y,
  size = 10.5,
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

/* ---------- Chapter 1: the lazy service takes traffic and fails on refunds ---------- */

const STRIP_X = 10;
const STRIP_W = WIDTH - 20;

function LazyScene({ copy, share, ended }: SceneProps) {
  const { lazy } = RECORDED.startup;
  const { done, failed } = lazyProgress(share);
  const xOf = (request: number) => STRIP_X + (request / lazy.requests) * STRIP_W;
  const height = 176;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <NamedBox x={10} y={8} w={64} name={copy.shop} />
      {share > 0.02 ? (
        <Label x={84} y={20} anchor="start" size={8.5} mono tone="probe">
          {copy.ready}
        </Label>
      ) : null}
      <rect x={STRIP_X} y={48} width={STRIP_W} height={18} rx={3} fill="none" stroke={GRID} />
      <rect
        x={STRIP_X}
        y={48}
        width={xOf(done) - STRIP_X}
        height={18}
        rx={3}
        fill={ROLE_FILL.service}
        stroke={INK}
        strokeWidth={0.6}
      />
      {lazy.failAt
        .filter((at) => at <= done)
        .map((at) => (
          <rect key={at} x={xOf(at) - 1.5} y={44} width={3} height={26} fill={toneColor("fail")} />
        ))}
      <Label x={STRIP_X} y={78} anchor="start" size={8} mono>
        0
      </Label>
      <Label x={STRIP_X + STRIP_W} y={78} anchor="end" size={8} mono>
        {copy.requestAxis(lazy.requests)}
      </Label>
      <Label x={10} y={98} anchor="start" size={10} mono weight={700} tone="on">
        {copy.ok(done - failed)}
      </Label>
      <Label
        x={96}
        y={98}
        anchor="start"
        size={10}
        mono
        weight={700}
        tone={failed ? "fail" : "idle"}
      >
        {copy.failed(failed)}
      </Label>
      {failed > 0 ? (
        <g>
          <Label x={10} y={120} anchor="start" size={7.5} mono tone="fail">
            {lazy.message}
          </Label>
          <Label x={10} y={136} anchor="start" size={8.5} tone="block">
            {copy.noName}
          </Label>
        </g>
      ) : null}
      {ended ? <Summary y={height - 12} tone="fail" text={copy.firstFail(lazy.firstFail)} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: the -check run exits before it listens ---------- */

function StartupScene({ copy, share, ended }: SceneProps) {
  const { strict, urlParse } = RECORDED.startup;
  const parsed = share > 0.15;
  const exited = share > 0.4;
  const [head, tail] = splitMessage(strict.message);
  const height = 168;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <NamedBox x={10} y={8} w={90} name={copy.urlParse} role="worker" />
      {parsed ? (
        <g>
          <Lane
            points={[
              [100, 20],
              [124, 20],
            ]}
            tone="block"
            weight={1}
          />
          <Label x={130} y={20} anchor="start" size={8} mono tone="block">
            {urlParse.err === "<nil>" ? copy.parsed : urlParse.err}
          </Label>
          <Label x={WIDTH - 10} y={20} anchor="end" size={8.5} weight={700} tone="block">
            {copy.passed}
          </Label>
        </g>
      ) : null}
      <NamedBox x={10} y={52} w={90} name={copy.shopCheck} tone={exited ? "fail" : undefined} />
      {exited ? (
        <g>
          <Label x={112} y={64} anchor="start" size={10} mono weight={700} tone="fail">
            {copy.exit(strict.exit)}
          </Label>
          <Label x={10} y={96} anchor="start" size={7.5} mono tone="fail">
            {head}
          </Label>
          <Label x={10} y={110} anchor="start" size={7.5} mono tone="fail">
            {tail}
          </Label>
          <Label x={10} y={132} anchor="start" size={9} tone="on">
            {copy.noTraffic}
          </Label>
        </g>
      ) : null}
      {ended ? (
        <Summary y={height - 12} tone="probe" text={copy.exitedIn(strict.medianMs, strict.runs)} />
      ) : null}
    </Diagram>
  );
}

/** Splits an error message after its first ": " that follows a quoted value, for two lines. */
function splitMessage(message: string): readonly [string, string] {
  const at = message.indexOf('": ');
  if (at < 0) return [message, ""];
  return [message.slice(0, at + 2), message.slice(at + 3)];
}

/* ---------- Chapters 3 and 4: the discount rate through the order layers ---------- */

const LAYER_W = 70;
const layerX = (index: number) => 10 + index * 86;
const LAYER_Y = 10;

function LayerRow({
  tones,
  values,
}: {
  readonly tones: readonly (Tone | undefined)[];
  readonly values: readonly (string | null)[];
}) {
  return (
    <g>
      {LAYERS.slice(1).map((layer, index) => (
        <Lane
          key={layer}
          points={[
            [layerX(index) + LAYER_W, LAYER_Y + 12],
            [layerX(index + 1), LAYER_Y + 12],
          ]}
          tone={tones[index + 1] === "idle" ? "idle" : "on"}
          weight={0.9}
        />
      ))}
      {LAYERS.map((layer, index) => (
        <g key={layer}>
          <NamedBox
            x={layerX(index)}
            y={LAYER_Y}
            w={LAYER_W}
            name={layer}
            role={index === 0 ? "store" : "service"}
            tone={tones[index]}
          />
          {values[index] ? (
            <Label
              x={layerX(index) + LAYER_W / 2}
              y={LAYER_Y + 38}
              size={8}
              mono
              tone={tones[index] === "fail" ? "fail" : "block"}
            >
              {values[index]}
            </Label>
          ) : null}
        </g>
      ))}
    </g>
  );
}

const TRAVEL_FROM = 0.08;
const TRAVEL_TO = 0.55;

function PropagateScene({ copy, share, ended }: SceneProps) {
  const { nocheck, clamp } = RECORDED.order;
  const travel = Math.max(0, Math.min(1, (share - TRAVEL_FROM) / (TRAVEL_TO - TRAVEL_FROM)));
  const reached = Math.floor(travel * (LAYERS.length - 1) + 1e-9);
  const crashed = travel >= 1;
  const values = LAYERS.map((layer, index) =>
    share >= TRAVEL_FROM && index <= reached ? copy.layerValue[layer] : null,
  );
  const tones = LAYERS.map((_, index) =>
    crashed && index === LAYERS.length - 1 ? ("fail" as const) : undefined,
  );
  const lane: [number, number][] = [
    [layerX(0) + LAYER_W / 2, LAYER_Y + 51],
    [layerX(LAYERS.length - 1) + LAYER_W / 2, LAYER_Y + 51],
  ];
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <LayerRow tones={tones} values={values} />
      {share >= TRAVEL_FROM && !crashed ? (
        <Packet points={lane} t={travel} tone="block" r={5} />
      ) : null}
      {crashed ? (
        <g>
          <Label x={WIDTH - 10} y={76} anchor="end" size={8} mono tone="fail">
            {nocheck.message}
          </Label>
          <Label x={10} y={98} anchor="start" size={8.5} weight={700}>
            {copy.stack}
          </Label>
          {nocheck.frames.map((frame, index) => (
            <Label key={frame} x={18} y={114 + index * 14} anchor="start" size={8} mono tone="on">
              {frame}
            </Label>
          ))}
          <Label x={18} y={114 + nocheck.frames.length * 14} anchor="start" size={8} tone="fail">
            {copy.notInStack}
          </Label>
        </g>
      ) : null}
      {ended ? (
        <Summary
          y={height - 12}
          size={9}
          tone="block"
          text={copy.clamp(clamp.negative, clamp.billed)}
        />
      ) : null}
    </Diagram>
  );
}

function GuardScene({ copy, share, ended }: SceneProps) {
  const { checked } = RECORDED.order;
  const stopped = share > 0.25;
  const tones = LAYERS.map((_, index) => {
    if (index === 0) return stopped ? ("fail" as const) : undefined;
    return stopped ? ("idle" as const) : undefined;
  });
  const values = LAYERS.map((layer, index) =>
    index === 0 && share > 0.08 ? copy.layerValue[layer] : null,
  );
  const [head, tail] = splitMessage(checked.message);
  const height = 150;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <LayerRow tones={tones} values={values} />
      {stopped ? (
        <g>
          <Label
            x={layerX(1) + 4}
            y={LAYER_Y + 38}
            anchor="start"
            size={9}
            weight={700}
            tone="fail"
          >
            {copy.stopped}
          </Label>
          <Label x={10} y={78} anchor="start" size={7.5} mono tone="fail">
            {head}
          </Label>
          <Label x={10} y={92} anchor="start" size={7.5} mono tone="fail">
            {tail}
          </Label>
          <Label x={10} y={112} anchor="start" size={9} mono weight={700} tone="on">
            {copy.billed(checked.billed)}
          </Label>
        </g>
      ) : null}
      {ended ? <Summary y={height - 12} tone="probe" text={copy.namesCause} /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: errcheck on the package that drops every error ---------- */

const COL_DEFAULTS = 236;
const COL_STRICT = 306;

function ErrcheckScene({ copy, share, ended }: SceneProps) {
  const { dropped, droppedDefaults, checked } = RECORDED.errcheck;
  const lit = Math.min(dropped.calls.length, Math.floor(Math.max(0, share - 0.1) / 0.1));
  const rowY = (index: number) => 34 + index * 20;
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={COL_DEFAULTS} y={14} size={8.5} weight={700}>
        {copy.defaults}
      </Label>
      <Label x={COL_STRICT} y={14} size={8.5} weight={700}>
        {copy.strictCfg}
      </Label>
      {dropped.calls.map((call, index) => {
        const y = rowY(index);
        const on = index < lit;
        const byDefault = (droppedDefaults.calls as readonly string[]).includes(call);
        return (
          <g key={call}>
            <Label x={10} y={y} anchor="start" size={8.5} mono tone="on">
              {call === "type-assertion" ? copy.typeAssertion : call}
            </Label>
            <rect
              x={COL_DEFAULTS - 20}
              y={y - 7}
              width={40}
              height={14}
              rx={3}
              fill={on && byDefault ? toneColor("fail") : ROLE_FILL.worker}
              fillOpacity={on && byDefault ? 0.3 : 1}
              stroke={on && byDefault ? toneColor("fail") : GRID}
            />
            <rect
              x={COL_STRICT - 20}
              y={y - 7}
              width={40}
              height={14}
              rx={3}
              fill={on ? toneColor("fail") : ROLE_FILL.worker}
              fillOpacity={on ? 0.3 : 1}
              stroke={on ? toneColor("fail") : GRID}
            />
          </g>
        );
      })}
      {ended ? (
        <Summary
          y={height - 14}
          tone="fail"
          text={copy.lintSummary(
            droppedDefaults.calls.length,
            dropped.calls.length,
            checked.calls.length,
          )}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: an optional exporter goes away ---------- */

const TL_X = 74;
const TL_W = WIDTH - TL_X - 10;

function OptionalScene({ copy, share, ended }: SceneProps) {
  const { cost } = RECORDED;
  const now = Math.floor(share * COST_SECONDS);
  const xOf = (t: number) => TL_X + (t / COST_SECONDS) * TL_W;
  const height = 190;
  const rows = [
    { label: copy.required, policy: "strict" as const, y: 64 },
    { label: copy.optional, policy: "tolerant" as const, y: 100 },
  ];
  const step = cost.flushEvery;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={28} anchor="start" size={8.5} mono tone="on">
        {copy.exporter}
      </Label>
      <rect x={TL_X} y={20} width={TL_W} height={16} rx={3} fill={ROLE_FILL.store} stroke={GRID} />
      {now >= cost.downFrom ? (
        <g>
          <rect
            x={xOf(cost.downFrom)}
            y={20}
            width={xOf(Math.min(now, cost.downUntil)) - xOf(cost.downFrom)}
            height={16}
            fill={toneColor("fail")}
            fillOpacity={0.3}
            stroke={toneColor("fail")}
          />
          <Label x={xOf(cost.downFrom)} y={10} anchor="start" size={8} tone="fail">
            {copy.closed}
          </Label>
        </g>
      ) : null}
      {rows.map(({ label, policy, y }) => {
        const segments: { from: number; to: number; serving: boolean }[] = [];
        for (let t = 0; t < now; t += step) {
          const serving = servingAt(policy, t);
          const last = segments.at(-1);
          if (last && last.serving === serving) last.to = Math.min(now, t + step);
          else segments.push({ from: t, to: Math.min(now, t + step), serving });
        }
        return (
          <g key={policy}>
            <Label x={10} y={y + 8} anchor="start" size={8.5} weight={700}>
              {label}
            </Label>
            <rect x={TL_X} y={y} width={TL_W} height={16} rx={3} fill="none" stroke={GRID} />
            {segments.map((segment) => (
              <rect
                key={segment.from}
                x={xOf(segment.from)}
                y={y}
                width={xOf(segment.to) - xOf(segment.from)}
                height={16}
                fill={segment.serving ? ROLE_FILL.service : toneColor("fail")}
                fillOpacity={segment.serving ? 1 : 0.35}
                stroke={segment.serving ? INK : toneColor("fail")}
                strokeWidth={0.5}
              />
            ))}
          </g>
        );
      })}
      <Label x={TL_X} y={128} anchor="start" size={8} mono>
        0
      </Label>
      <Label x={TL_X + TL_W} y={128} anchor="end" size={8} mono>
        {copy.seconds(COST_SECONDS)}
      </Label>
      {ended ? (
        <g>
          <Label x={10} y={150} anchor="start" size={9.5} mono weight={700} tone="fail">
            {copy.availability(
              copy.required,
              cost.strict.served,
              cost.strict.requests,
              cost.strict.availability,
            )}
          </Label>
          <Label x={10} y={166} anchor="start" size={9.5} mono weight={700} tone="probe">
            {copy.availability(
              copy.optional,
              cost.tolerant.served,
              cost.tolerant.requests,
              cost.tolerant.availability,
            )}
          </Label>
          <Label x={WIDTH - 10} y={182} anchor="end" size={8}>
            {copy.modelNote}
          </Label>
        </g>
      ) : null}
    </Diagram>
  );
}
