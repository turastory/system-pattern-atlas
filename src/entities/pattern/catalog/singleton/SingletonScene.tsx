import { COPY } from "@/entities/pattern/catalog/singleton/copy";
import { RECORDED, TESTS } from "@/entities/pattern/catalog/singleton/recordedRuns";
import {
  seedResults,
  togetherRun,
  type SceneId,
  type Store,
} from "@/entities/pattern/catalog/singleton/simulation";
import { EVENT_AT, litCount } from "@/entities/pattern/catalog/singleton/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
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
export function SingletonScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "perRequest":
      return <ConnsScene {...props} shared={false} />;
    case "shared":
      return <ConnsScene {...props} shared />;
    case "race":
      return <InitScene {...props} variant="lazy" />;
    case "once":
      return <InitScene {...props} variant="once" />;
    case "order":
      return <OrderScene {...props} store="global" />;
    case "injected":
      return <OrderScene {...props} store="injected" />;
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
  readonly role?: keyof typeof ROLE_FILL;
  readonly tone?: Tone;
  readonly children?: React.ReactNode;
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
  y,
  tone,
}: {
  readonly text: string;
  readonly y: number;
  readonly tone: Tone;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/** A small square that is grey until lit, then takes `tone`. */
function Cell({
  x,
  y,
  w,
  h,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone?: Tone;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={1.5}
      fill={tone ? toneColor(tone) : ROLE_FILL.worker}
      fillOpacity={tone ? 0.35 : 1}
      stroke={tone ? toneColor(tone) : WIRE}
      strokeWidth={0.8}
    />
  );
}

/* ---------- Chapters 1 and 2: connections per request, and with one shared client ---------- */

function ConnsScene({ copy, share, ended, shared }: SceneProps & { readonly shared: boolean }) {
  const { conns } = RECORDED;
  const done = litCount(conns.requests, share);
  const opened = shared ? Math.min(done, conns.shared) : Math.min(done, conns.perRequest);
  const height = 168;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={12} y={24} w={132} h={30} role="client" tone={shared ? "probe" : undefined}>
        <Label x={78} y={39} size={8.5} weight={600} tone="on">
          {shared ? copy.sharedClient : copy.perRequestClient}
        </Label>
      </Box>
      <Label x={78} y={70} size={9} mono weight={700} tone="on">
        {copy.requests(done)}
      </Label>
      <Lane
        points={[
          [144, 39],
          [162, 39],
        ]}
        tone={done > 0 ? "on" : "idle"}
        weight={1}
      />
      <Box x={162} y={24} w={60} h={30} role="service">
        <Label x={192} y={39} size={8} weight={600} tone="on">
          {copy.server}
        </Label>
      </Box>
      {Array.from({ length: conns.requests }, (_, index) => (
        <Cell
          key={index}
          x={234 + (index % 10) * 11}
          y={10 + Math.floor(index / 10) * 11}
          w={9}
          h={9}
          tone={index < opened ? (shared ? "probe" : "block") : undefined}
        />
      ))}
      <Label x={288} y={128} size={8.5} tone="on">
        {copy.newConns}
      </Label>
      {ended ? (
        <Summary
          text={copy.connSummary(conns.requests, shared ? conns.shared : conns.perRequest)}
          y={height - 12}
          tone={shared ? "probe" : "block"}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 3 and 4: eight goroutines ask at once ---------- */

function InitScene({
  copy,
  share,
  ended,
  variant,
}: SceneProps & { readonly variant: "lazy" | "once" }) {
  const { trials, race } = RECORDED;
  const run = trials[variant];
  const n = trials.goroutines;
  const lit = litCount(n, share);
  const released = share >= EVENT_AT;
  const lazy = variant === "lazy";
  const height = 214;
  const grown = Math.min(1, Math.max(0, (share - EVENT_AT) / (0.8 - EVENT_AT)));
  const barW = 328;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {Array.from({ length: n }, (_, index) => {
        const x = 12 + index * 42;
        return (
          <g key={index}>
            <Box x={x} y={8} w={36} h={20} role="worker">
              <Label x={x + 18} y={18} size={8} mono tone="on">
                {copy.goroutine(index + 1)}
              </Label>
            </Box>
            <Lane
              points={[
                [x + 18, 28],
                [176, 54],
              ]}
              tone={released ? "on" : "idle"}
              weight={0.8}
              arrow={false}
            />
          </g>
        );
      })}
      <Box x={106} y={54} w={140} h={24} role="gate">
        <Label x={176} y={66} size={8.5} mono weight={600} tone="on">
          {lazy ? copy.nilCheck : copy.onceValue}
        </Label>
      </Box>
      {Array.from({ length: n }, (_, index) => {
        const x = 12 + index * 42;
        const on = index < lit;
        const builds = lazy ? index < run.maxBuilt : index === 0;
        const tone: Tone | undefined = on
          ? builds
            ? lazy
              ? "fail"
              : "probe"
            : "idle"
          : undefined;
        return (
          <g key={index}>
            <Lane
              points={[
                [176, 78],
                [x + 18, 100],
              ]}
              tone={on ? "on" : "idle"}
              weight={0.8}
              arrow={false}
            />
            <Box x={x} y={100} w={36} h={22} role="store" tone={tone === "idle" ? undefined : tone}>
              {on ? (
                <Label x={x + 18} y={111} size={7.5} tone={builds ? "on" : "idle"}>
                  {builds ? copy.built : copy.waiting}
                </Label>
              ) : null}
            </Box>
          </g>
        );
      })}
      <Label x={12} y={142} anchor="start" size={8.5} weight={600} tone="on">
        {copy.multiBuilt(run.builtMoreThanOnce, run.trials)}
      </Label>
      <rect x={12} y={150} width={barW} height={12} rx={2} fill={ROLE_FILL.worker} stroke={WIRE} />
      {run.builtMoreThanOnce > 0 ? (
        <rect
          x={12}
          y={150}
          width={(run.builtMoreThanOnce / run.trials) * barW * grown}
          height={12}
          rx={2}
          fill={toneColor("fail")}
          fillOpacity={0.4}
          stroke={toneColor("fail")}
        />
      ) : null}
      {ended ? (
        <Summary
          text={copy.raceVerdict(race[variant].reports, race[variant].exit)}
          y={height - 14}
          tone={lazy ? "fail" : "probe"}
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 5 and 6: test order with a singleton store, and with injected ones ---------- */

function OrderScene({ copy, share, ended, store }: SceneProps & { readonly store: Store }) {
  const together = togetherRun(store);
  const seeds = seedResults(store);
  const lit = litCount(TESTS.length * 2 + seeds.length, share);
  const { shuffle } = RECORDED.order;
  const height = 204;
  const testBox = (name: string, index: number, y: number, pass: boolean, on: boolean) => {
    const x = 12 + index * 112;
    return (
      <Box
        key={`${y}-${name}`}
        x={x}
        y={y}
        w={104}
        h={26}
        role="worker"
        tone={on ? (pass ? "probe" : "fail") : undefined}
      >
        <Label x={x + 52} y={y + 13} size={7} mono tone="on">
          {name}
        </Label>
      </Box>
    );
  };
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={12} y={12} anchor="start" size={8.5} weight={600} tone="on">
        {copy.alone}
      </Label>
      {TESTS.map((test, index) =>
        testBox(
          test.replace(/^Test/, ""),
          index,
          20,
          RECORDED.order.alone[test] === "PASS",
          index < lit,
        ),
      )}
      <Label x={12} y={62} anchor="start" size={8.5} weight={600} tone="on">
        {`${copy.together} (${store === "global" ? copy.store : copy.ownStore})`}
      </Label>
      {together.map((test, index) =>
        testBox(test.test, index, 70, test.pass, TESTS.length + index < lit),
      )}
      <Label x={12} y={114} anchor="start" size={8.5} weight={600} mono tone="on">
        {copy.seeds(seeds.length)}
      </Label>
      {seeds.map((seed, index) => (
        <Cell
          key={seed.seed}
          x={12 + index * 16.4}
          y={122}
          w={14}
          h={16}
          tone={TESTS.length * 2 + index < lit ? (seed.pass ? "probe" : "fail") : undefined}
        />
      ))}
      {ended ? (
        <Summary
          text={copy.shuffleSummary(shuffle[store].fail, seeds.length)}
          y={height - 36}
          tone={store === "global" ? "fail" : "probe"}
        />
      ) : null}
      {ended && store === "injected" ? (
        <Summary
          text={copy.lintSummary(RECORDED.lint.globalflags, RECORDED.lint.injectedcheckout)}
          y={height - 14}
          tone="probe"
        />
      ) : null}
    </Diagram>
  );
}
