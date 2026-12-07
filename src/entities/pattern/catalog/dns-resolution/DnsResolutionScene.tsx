import { COPY } from "@/entities/pattern/catalog/dns-resolution/copy";
import { RECORDED } from "@/entities/pattern/catalog/dns-resolution/recordedRuns";
import {
  B,
  digOf,
  firstAt,
  lookupOf,
  outcomeOf,
  ROLES,
  upstreamOf,
  type SceneId,
} from "@/entities/pattern/catalog/dns-resolution/simulation";
import {
  recordedAt,
  seconds,
  shown,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/dns-resolution/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, toneColor, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_800;

/** Recorded windows (ms) and how fast each scene plays them (scene ms per recorded ms). */
const WINDOWS: Record<SceneId, { from: number; to: number; slow: number }> = {
  walk: { from: -20, to: 240, slow: 22 },
  cached: { from: -200, to: 5_000, slow: 1.1 },
  stale: { from: -4_000, to: 12_000, slow: 0.4 },
  negative: { from: -3_000, to: 11_000, slow: 0.45 },
  client: { from: -4_000, to: 31_000, slow: 0.2 },
  ndots: { from: 0, to: 4_400, slow: 1.4 },
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene: a recorded local DNS run replayed. */
export function DnsResolutionScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const window = WINDOWS[scene];
  const length = (window.to - window.from) * window.slow;
  const time = useLoopTime(length + HOLD_MS, length);
  const ended = time >= length;
  const at = recordedAt(window, Math.min(time, length));
  const outcome = outcomeOf(RECORDED, scene);
  const strip: Strip = { x: 70, w: 270, from: window.from, to: window.to };
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene === "walk" ? <WalkView at={at} copy={copy} /> : null}
      {scene === "cached" ? <CachedView at={at} copy={copy} /> : null}
      {scene === "stale" ? <StaleView at={at} copy={copy} strip={strip} /> : null}
      {scene === "negative" ? <NegativeView at={at} copy={copy} strip={strip} /> : null}
      {scene === "client" ? <ClientView at={at} copy={copy} strip={strip} /> : null}
      {scene === "ndots" ? <NdotsView at={at} copy={copy} /> : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={342}
          y={236}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "walked-down" || outcome === "from-cache" ? "on" : "fail"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Shared pieces ---------- */

function Box({
  x,
  y,
  w,
  name,
  value,
  role,
  tone = "on",
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly name: string;
  readonly value: string;
  readonly role: Role;
  readonly tone?: Tone;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={34}
        rx={7}
        fill={ROLE_FILL[role]}
        stroke={tone === "on" ? INK : toneColor(tone)}
        strokeWidth={tone === "on" ? 1.2 : 2}
      />
      <Label x={x + w / 2} y={y + 11} size={10} weight={600} tone="on">
        {name}
      </Label>
      <Label x={x + w / 2} y={y + 24} size={9.5} mono tone="on">
        {value}
      </Label>
    </g>
  );
}

function Header({ left, right }: { readonly left: string; readonly right?: string }) {
  return (
    <g>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {left}
      </Label>
      {right ? (
        <Label x={342} y={10} anchor="end" size={10} mono>
          {right}
        </Label>
      ) : null}
    </g>
  );
}

function Caption({ children }: { readonly children: string }) {
  return (
    <Label x={10} y={214} anchor="start" size={11} weight={600} tone="on">
      {children}
    </Label>
  );
}

/* ---------- Walk: the cold lookup goes root, TLD, authoritative ---------- */

const SERVER_Y = [28, 82, 136] as const;

function WalkView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const [, , total] = digOf(RECORDED, "cold");
  const queries = upstreamOf(RECORDED, "cold");
  const seen = queries.filter((query) => query[0] <= at);
  const last = seen.at(-1);
  const done = at >= total;
  const caption = done
    ? copy.walkSteps.done(total, queries.length)
    : last
      ? copy.walkSteps[ROLES[last[1]] ?? "root"]
      : copy.walkSteps.ask;
  return (
    <g>
      <Header left={copy.walkSetup} right={copy.clockMs(Math.max(0, Math.round(at)))} />
      <Box x={10} y={82} w={70} name={copy.client} value="" role="client" />
      <Box
        x={112}
        y={82}
        w={90}
        name={copy.resolver}
        value={done ? copy.cacheHas : copy.cacheEmpty}
        role="cache"
      />
      <Lane
        points={[
          [80, 99],
          [112, 99],
        ]}
        tone="on"
        weight={1}
        arrow={!done}
      />
      {ROLES.map((role, index) => {
        const count = seen.filter((query) => query[1] === index).length;
        const active = !done && last?.[1] === index;
        const y = SERVER_Y[index] ?? 0;
        return (
          <g key={role}>
            <Lane
              points={[
                [202, 99],
                [232, y + 17],
              ]}
              tone={active ? "probe" : count > 0 ? "on" : "idle"}
              weight={active ? 2 : 1}
            />
            <Box
              x={232}
              y={y}
              w={110}
              name={copy.role[role]}
              value={copy.queries(count)}
              role="store"
              tone={active ? "probe" : "on"}
            />
          </g>
        );
      })}
      {seen.map((query, index) => (
        <Label
          key={query[0]}
          x={10 + (index % 3) * 112}
          y={180 + Math.floor(index / 3) * 13}
          anchor="start"
          size={9}
          mono
          tone={index === seen.length - 1 && !done ? "probe" : "on"}
        >
          {`${query[0]}ms ${query[2]}`}
        </Label>
      ))}
      <Caption>{caption}</Caption>
    </g>
  );
}

/* ---------- Cached: the same name again, another name in the zone ---------- */

const DIG_ROWS = ["cold", "warm", "sibling", "warm2"] as const;

function CachedView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const max = digOf(RECORDED, "cold")[2];
  return (
    <g>
      <Header left={copy.digHeader} />
      {DIG_ROWS.map((label, index) => {
        const [, sentAt, ms] = digOf(RECORDED, label);
        if (at < sentAt) return null;
        const y = 40 + index * 40;
        const upstream = upstreamOf(RECORDED, label).length;
        const width = Math.max(2, (ms / max) * 150);
        return (
          <g key={label}>
            <Label x={10} y={y} anchor="start" size={10} weight={600} tone="on">
              {copy.digRows[label] ?? label}
            </Label>
            <rect
              x={10}
              y={y + 9}
              width={width}
              height={10}
              rx={2}
              fill={upstream > 0 ? toneColor("probe") : INK}
            />
            <Label x={20 + width} y={y + 14} anchor="start" size={10} mono tone="on">
              {copy.digValue(ms, upstream)}
            </Label>
          </g>
        );
      })}
      <Caption>
        {at < digOf(RECORDED, "warm")[1]
          ? copy.cachedSteps.cold
          : at >= digOf(RECORDED, "sibling")[1] && at < digOf(RECORDED, "warm2")[1]
            ? copy.cachedSteps.sibling
            : copy.cachedSteps.warm}
      </Caption>
    </g>
  );
}

/* ---------- Time strips: answers before and after a change ---------- */

function Ticks({
  items,
  strip,
  now,
  y,
  tone,
}: {
  readonly items: readonly (readonly [number, number, ...unknown[]])[];
  readonly strip: Strip;
  readonly now: number;
  readonly y: number;
  readonly tone: (value: number) => Tone;
}) {
  return (
    <g>
      <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} />
      {shown(items, strip, now).map((item) => (
        <line
          key={item[0]}
          x1={stripX(strip, item[0])}
          x2={stripX(strip, item[0])}
          y1={y - 6}
          y2={y + 6}
          stroke={toneColor(tone(item[1]))}
          strokeWidth={1.2}
        />
      ))}
    </g>
  );
}

function ChangeMark({
  strip,
  at,
  y1,
  y2,
  label,
}: {
  readonly strip: Strip;
  readonly at: number;
  readonly y1: number;
  readonly y2: number;
  readonly label: string;
}) {
  const x = stripX(strip, at);
  return (
    <g>
      <line x1={x} x2={x} y1={y1} y2={y2} stroke={toneColor("fail")} strokeWidth={1.4} />
      <Label x={x + 3} y={y1 - 5} anchor="start" size={9} tone="fail">
        {label}
      </Label>
    </g>
  );
}

const abTone = (value: number): Tone => (value === B ? "probe" : "on");

function StaleView({
  at,
  copy,
  strip,
}: {
  readonly at: number;
  readonly copy: Copy;
  readonly strip: Strip;
}) {
  const { stale } = RECORDED;
  const flip = firstAt(stale.resolver, B) ?? 0;
  const poll = stale.resolver.filter((item) => item[0] <= at).at(-1);
  const lanes = [
    { name: copy.authLane, y: 70, items: stale.auth },
    { name: copy.resolverLane, y: 110, items: stale.resolver },
  ];
  return (
    <g>
      <Header left={copy.staleSetup} right={copy.clockS(seconds(Math.max(0, at)))} />
      {lanes.map((lane) => (
        <g key={lane.name}>
          <Label x={10} y={lane.y} anchor="start" size={10} weight={600} tone="on">
            {lane.name}
          </Label>
          <Ticks items={lane.items} strip={strip} now={at} y={lane.y} tone={abTone} />
        </g>
      ))}
      {at >= 0 ? (
        <ChangeMark strip={strip} at={0} y1={52} y2={122} label={copy.changeMark} />
      ) : null}
      {poll ? (
        <Label x={10} y={150} anchor="start" size={10} mono tone={abTone(poll[1])}>
          {`${copy.resolverLane}: ${copy.answer(poll[1] === B ? "b" : "a", poll[2])}`}
        </Label>
      ) : null}
      {at >= flip ? (
        <Label x={342} y={150} anchor="end" size={10} mono tone="probe">
          {copy.flipAt(copy.resolverLane, seconds(flip))}
        </Label>
      ) : null}
      <Caption>
        {at < 0
          ? copy.staleSteps.before
          : at < flip
            ? copy.staleSteps.after
            : copy.staleSteps.flipped}
      </Caption>
    </g>
  );
}

function NegativeView({
  at,
  copy,
  strip,
}: {
  readonly at: number;
  readonly copy: Copy;
  readonly strip: Strip;
}) {
  const { negative } = RECORDED;
  const flip = firstAt(negative.resolver, 1) ?? 0;
  const poll = negative.resolver.filter((item) => item[0] <= at).at(-1);
  const foundTone = (value: number): Tone => (value === 1 ? "on" : "fail");
  const lanes = [
    { name: copy.authLane, y: 70, items: negative.auth },
    { name: copy.resolverLane, y: 110, items: negative.resolver },
  ];
  return (
    <g>
      <Header left={copy.negativeSetup} right={copy.clockS(seconds(Math.max(0, at)))} />
      {lanes.map((lane) => (
        <g key={lane.name}>
          <Label x={10} y={lane.y} anchor="start" size={10} weight={600} tone="on">
            {lane.name}
          </Label>
          <Ticks items={lane.items} strip={strip} now={at} y={lane.y} tone={foundTone} />
        </g>
      ))}
      {at >= 0 ? (
        <ChangeMark strip={strip} at={0} y1={52} y2={122} label={copy.changeMark} />
      ) : null}
      {negative.upstream
        .filter((upAt) => upAt <= at)
        .map((upAt) => (
          <g key={upAt}>
            <circle cx={stripX(strip, upAt)} cy={128} r={3} fill={toneColor("probe")} />
          </g>
        ))}
      <Label x={10} y={128} anchor="start" size={9} tone="probe">
        {copy.upstreamMark}
      </Label>
      {poll ? (
        <Label x={10} y={150} anchor="start" size={10} mono tone={foundTone(poll[1])}>
          {`${copy.resolverLane}: ${poll[1] === 1 ? copy.found : copy.nx}, TTL ${poll[2]}`}
        </Label>
      ) : null}
      {at >= flip ? (
        <Label x={342} y={150} anchor="end" size={10} mono tone="on">
          {`${copy.found} ${seconds(flip)}`}
        </Label>
      ) : null}
      <Caption>
        {at < 0
          ? copy.negativeSteps.before
          : at < flip
            ? copy.negativeSteps.after
            : copy.negativeSteps.flipped}
      </Caption>
    </g>
  );
}

function ClientView({
  at,
  copy,
  strip,
}: {
  readonly at: number;
  readonly copy: Copy;
  readonly strip: Strip;
}) {
  const { stale } = RECORDED;
  const resolverFlip = firstAt(stale.resolver, B) ?? 0;
  const jvmFlip = firstAt(stale.java, B) ?? 0;
  const lanes = [
    { name: copy.resolverLane, y: 60, items: stale.resolver },
    { name: copy.goLane, y: 95, items: stale.go },
    { name: copy.jvmLane, y: 130, items: stale.java },
  ];
  return (
    <g>
      <Header left={copy.clientSetup} right={copy.clockS(seconds(Math.max(0, at)))} />
      {lanes.map((lane) => (
        <g key={lane.name}>
          <Label x={10} y={lane.y} anchor="start" size={10} weight={600} tone="on">
            {lane.name}
          </Label>
          <Ticks items={lane.items} strip={strip} now={at} y={lane.y} tone={abTone} />
        </g>
      ))}
      {at >= 0 ? (
        <ChangeMark strip={strip} at={0} y1={42} y2={142} label={copy.changeMark} />
      ) : null}
      {at >= jvmFlip ? (
        <Label x={342} y={160} anchor="end" size={10} mono tone="probe">
          {copy.flipAt(copy.jvmLane, seconds(jvmFlip))}
        </Label>
      ) : at >= resolverFlip ? (
        <Label x={342} y={160} anchor="end" size={10} mono tone="probe">
          {copy.flipAt(copy.goLane, seconds(firstAt(stale.go, B) ?? 0))}
        </Label>
      ) : null}
      <Label x={10} y={185} anchor="start" size={10} mono tone="on">
        {copy.asked(stale.asked.go, stale.asked.java)}
      </Label>
      <Caption>
        {at < resolverFlip
          ? copy.clientSteps.before
          : at < jvmFlip
            ? copy.clientSteps.resolver
            : copy.clientSteps.jvm}
      </Caption>
    </g>
  );
}

/* ---------- ndots: one lookup, many names ---------- */

/** Scene ms per query line as it appears. */
const LINE_MS = 340;

function NdotsView({ at, copy }: { readonly at: number; readonly copy: Copy }) {
  const short = lookupOf(RECORDED, "go", "api.app.test");
  const full = lookupOf(RECORDED, "go", "api.app.test.");
  const glibcShort = lookupOf(RECORDED, "glibc", "api.app.test");
  const glibcFull = lookupOf(RECORDED, "glibc", "api.app.test.");
  const blocks = [
    { lookup: short, y: 30, start: 0 },
    { lookup: full, y: 150, start: (short.queries.length + 1) * LINE_MS },
  ];
  const fullStart = blocks[1]?.start ?? 0;
  const end = fullStart + (full.queries.length + 1) * LINE_MS;
  return (
    <g>
      <Header left={copy.ndotsSetup} />
      {blocks.map((block) =>
        at < block.start ? null : (
          <g key={block.lookup.name}>
            <Label x={10} y={block.y} anchor="start" size={10} weight={600} tone="on" mono>
              {copy.lookupHeader("Go", block.lookup.name, block.lookup.queries.length)}
            </Label>
            {block.lookup.queries.map((query, index) =>
              at < block.start + (index + 1) * LINE_MS ? null : (
                <Label
                  key={query}
                  x={20}
                  y={block.y + 14 + index * 12.5}
                  anchor="start"
                  size={8.5}
                  mono
                  tone={query.startsWith("api.app.test. ") ? "on" : "fail"}
                >
                  {query}
                </Label>
              ),
            )}
          </g>
        ),
      )}
      {at >= end ? (
        <Label x={10} y={190} anchor="start" size={10} mono tone="on">
          {copy.ndotsSummary(
            [short.queries.length, full.queries.length],
            [glibcShort.queries.length, glibcFull.queries.length],
          )}
        </Label>
      ) : null}
      <Caption>{at < fullStart ? copy.ndotsSteps.search : copy.ndotsSteps.fqdn}</Caption>
    </g>
  );
}
