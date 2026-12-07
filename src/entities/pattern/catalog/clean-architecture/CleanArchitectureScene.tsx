import { COPY } from "@/entities/pattern/catalog/clean-architecture/copy";
import {
  CLEAN_IMPORTS,
  CLEAN_PACKAGES,
  LAYERED_IMPORTS,
  LAYERED_PACKAGES,
  LINT,
  RETESTS,
  SIZE,
  type CleanPackage,
  type RetestName,
} from "@/entities/pattern/catalog/clean-architecture/recordedRuns";
import {
  packageAt,
  packageTone,
  type RingLayout,
} from "@/entities/pattern/catalog/clean-architecture/stage";
import {
  HOLD_MS,
  sceneRunMs,
  type CleanSceneSpec,
} from "@/entities/pattern/catalog/clean-architecture/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node, Packet, StepBadge } from "@/shared/sim/diagram";
import { pathD, type Point } from "@/shared/sim/geometry";
import {
  INK,
  MUTED,
  PAPER,
  ROLE_FILL,
  toneColor,
  WIRE,
  type Role,
  type Tone,
} from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 220;
export const RINGS: RingLayout = { cx: 124, cy: 104, radii: [22, 46, 70, 94] };
export const RING_FILLS: readonly Role[] = ["store", "service", "queue", "worker"];

type Copy = (typeof COPY)[keyof typeof COPY];

/** One recorded run, looping with no controls. */
export function CleanArchitectureScene({ scene }: { readonly scene: CleanSceneSpec }) {
  const copy = COPY[useLocale()];
  const runMs = sceneRunMs(scene);
  const time = useLoopTime(runMs + HOLD_MS, runMs);
  const progress = Math.min(time, runMs) / runMs;
  const ended = time >= runMs;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {scene.kind === "layered" ? (
        <LayeredScene copy={copy} run={scene.run} progress={progress} ended={ended} />
      ) : scene.kind === "rings" ? (
        <RingsScene copy={copy} run={scene.run} progress={progress} ended={ended} />
      ) : scene.kind === "flow" ? (
        <FlowScene copy={copy} progress={progress} ended={ended} />
      ) : scene.kind === "lint" ? (
        <LintScene copy={copy} progress={progress} ended={ended} />
      ) : (
        <CostScene copy={copy} progress={progress} ended={ended} />
      )}
    </Diagram>
  );
}

/** A straight arrow from `from` to `to`, stopping `gap` short of both ends. */
function Arrow({
  from,
  to,
  gap = 8,
  stroke = INK,
  dashed = false,
}: {
  readonly from: Point;
  readonly to: Point;
  readonly gap?: number;
  readonly stroke?: string;
  readonly dashed?: boolean;
}) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const a: Point = [from[0] + ux * gap, from[1] + uy * gap];
  const b: Point = [to[0] - ux * gap, to[1] - uy * gap];
  const head = `M${b[0]} ${b[1]}L${b[0] - ux * 5 - uy * 3} ${b[1] - uy * 5 + ux * 3}L${b[0] - ux * 5 + uy * 3} ${b[1] - uy * 5 - ux * 3}Z`;
  return (
    <g>
      <path
        d={pathD([a, b])}
        stroke={stroke}
        strokeWidth={1}
        strokeDasharray={dashed ? "3 2.5" : undefined}
        fill="none"
      />
      <path d={head} fill={stroke} />
    </g>
  );
}

function Legend({ copy, x, y }: { readonly copy: Copy; readonly x: number; readonly y: number }) {
  const items: { text: string; tone?: Tone }[] = [
    { text: copy.changed, tone: "fail" },
    { text: copy.reran, tone: "block" },
    { text: copy.cached },
  ];
  return (
    <g>
      {items.map((item, index) => (
        <g key={item.text}>
          <circle
            cx={x}
            cy={y + index * 16}
            r={4.5}
            fill={item.tone ? toneColor(item.tone) : PAPER}
            stroke={item.tone ? "none" : WIRE}
          />
          <Label x={x + 9} y={y + index * 16} anchor="start" size={9}>
            {item.text}
          </Label>
        </g>
      ))}
    </g>
  );
}

function Outcome({ text, tone }: { readonly text: string; readonly tone: Tone }) {
  return (
    <Label x={WIDTH - 12} y={HEIGHT - 10} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

function LayeredScene({
  copy,
  run,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly run: RetestName;
  readonly progress: number;
  readonly ended: boolean;
}) {
  const x = 120;
  const y: Record<string, number> = { web: 40, service: 100, storage: 160 };
  const roles: Record<string, Role> = { web: "client", service: "service", storage: "store" };
  const result = RETESTS[run];
  return (
    <g>
      {LAYERED_PACKAGES.flatMap((pkg) =>
        LAYERED_IMPORTS[pkg].map((dep) =>
          dep === "storage" && pkg === "web" ? (
            <g key={`${pkg}-${dep}`}>
              <path
                d={`M${x + 56} ${y.web}C${x + 92} ${y.web} ${x + 92} ${y.storage} ${x + 62} ${y.storage}`}
                fill="none"
                stroke={INK}
                strokeWidth={1}
              />
              <path d={`M${x + 56} ${y.storage}l6 -3v6Z`} fill={INK} />
            </g>
          ) : (
            <Arrow key={`${pkg}-${dep}`} from={[x, y[pkg] ?? 0]} to={[x, y[dep] ?? 0]} gap={18} />
          ),
        ),
      )}
      {LAYERED_PACKAGES.map((pkg) => (
        <Node
          key={pkg}
          x={x}
          y={y[pkg] ?? 0}
          w={110}
          h={30}
          role={roles[pkg] ?? "service"}
          label={pkg}
          fontSize={11}
          radius={6}
          tone={packageTone(run, pkg, progress)}
        />
      ))}
      <Label x={x + 96} y={(y.web! + y.storage!) / 2} anchor="start" size={9}>
        {copy.imports}
      </Label>
      <Legend copy={copy} x={268} y={60} />
      {ended ? (
        <Outcome text={copy.retest(result.reran.length, result.total)} tone="block" />
      ) : null}
    </g>
  );
}

function Rings({ copy }: { readonly copy: Copy }) {
  return (
    <g>
      {[3, 2, 1, 0].map((ring) => (
        <circle
          key={ring}
          cx={RINGS.cx}
          cy={RINGS.cy}
          r={RINGS.radii[ring]}
          fill={ROLE_FILL[RING_FILLS[ring] ?? "worker"]}
          stroke={WIRE}
          strokeWidth={1}
        />
      ))}
      {copy.rings.map((name, ring) => (
        <g key={name}>
          <rect
            x={250}
            y={12 + ring * 13 - 5}
            width={10}
            height={10}
            rx={2}
            fill={ROLE_FILL[RING_FILLS[ring] ?? "worker"]}
            stroke={WIRE}
          />
          <Label x={265} y={12 + ring * 13} anchor="start" size={9}>
            {name}
          </Label>
        </g>
      ))}
    </g>
  );
}

/** A package as a numbered badge; the list beside the circles names each number. */
function PackageDot({ pkg, tone }: { readonly pkg: CleanPackage; readonly tone?: Tone }) {
  const [x, y] = packageAt(RINGS, pkg);
  return <StepBadge x={x} y={y} n={CLEAN_PACKAGES.indexOf(pkg) + 1} r={8} tone={tone ?? "idle"} />;
}

/** The numbered package names, right of the circles. */
function PackageList({ y }: { readonly y: number }) {
  return (
    <g>
      {CLEAN_PACKAGES.map((pkg, index) => (
        <g key={pkg}>
          <StepBadge x={256} y={y + index * 14} n={index + 1} r={5.5} tone="on" />
          <Label x={266} y={y + index * 14} anchor="start" size={8.5} mono tone="on">
            {pkg.split("/").at(-1)}
          </Label>
        </g>
      ))}
    </g>
  );
}

function ImportArrows({ stroke }: { readonly stroke: string }) {
  return (
    <g>
      {CLEAN_PACKAGES.flatMap((pkg) =>
        CLEAN_IMPORTS[pkg].map((dep) => (
          <Arrow
            key={`${pkg}-${dep}`}
            from={packageAt(RINGS, pkg)}
            to={packageAt(RINGS, dep)}
            gap={11}
            stroke={stroke}
          />
        )),
      )}
    </g>
  );
}

function RingsScene({
  copy,
  run,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly run: RetestName;
  readonly progress: number;
  readonly ended: boolean;
}) {
  const result = RETESTS[run];
  return (
    <g>
      <Rings copy={copy} />
      <ImportArrows stroke={MUTED} />
      {CLEAN_PACKAGES.map((pkg) => (
        <PackageDot key={pkg} pkg={pkg} tone={packageTone(run, pkg, progress)} />
      ))}
      <PackageList y={74} />
      <Legend copy={copy} x={256} y={164} />
      {ended ? (
        <Outcome text={copy.retest(result.reran.length, result.total)} tone="block" />
      ) : null}
    </g>
  );
}

/** One request: controller, use case, gateway and back, use case, presenter. */
const FLOW: readonly CleanPackage[] = [
  "adapter/controller",
  "usecase",
  "adapter/gateway",
  "usecase",
  "adapter/presenter",
];

function FlowScene({
  copy,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly progress: number;
  readonly ended: boolean;
}) {
  const points = FLOW.map((pkg) => packageAt(RINGS, pkg));
  const hop = Math.min(FLOW.length - 2, Math.floor(progress * (FLOW.length - 1)));
  return (
    <g>
      <Rings copy={copy} />
      <ImportArrows stroke={INK} />
      {FLOW.slice(1).map((pkg, index) =>
        index <= hop ? (
          <path
            key={`${pkg}-${index}`}
            d={pathD([points[index]!, points[index + 1]!])}
            stroke={toneColor("probe")}
            strokeWidth={1.4}
            strokeDasharray="4 3"
            fill="none"
            transform={`translate(0 ${index % 2 === 0 ? -4 : 4})`}
          />
        ) : null,
      )}
      {ended ? null : <Packet points={points} t={progress} r={4} tone="probe" />}
      {CLEAN_PACKAGES.map((pkg) => (
        <PackageDot key={pkg} pkg={pkg} tone="on" />
      ))}
      <PackageList y={74} />
      <g>
        <path d="M250 164H264" stroke={INK} strokeWidth={1} />
        <Label x={268} y={164} anchor="start" size={9}>
          {copy.imports}
        </Label>
        <path
          d="M250 180H264"
          stroke={toneColor("probe")}
          strokeWidth={1.4}
          strokeDasharray="4 3"
        />
        <Label x={268} y={180} anchor="start" size={9}>
          {copy.flow}
        </Label>
      </g>
      {ended ? <Outcome text={copy.flowOutcome} tone="probe" /> : null}
    </g>
  );
}

function LintScene({
  copy,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly progress: number;
  readonly ended: boolean;
}) {
  const lines: { text: string; tone: Tone }[] = [
    { text: `$ ${copy.lint.build}`, tone: "on" },
    { text: copy.lint.ok, tone: "probe" },
    { text: `$ ${copy.lint.lint}`, tone: "on" },
    ...LINT.violations.flatMap((violation) => [
      {
        text: `${violation.file}: import '${violation.importPath.replace(/^example\.com\/tasks\/clean\//, ".../")}'`,
        tone: "fail" as const,
      },
      { text: `  is not allowed from list '${violation.list}' (depguard)`, tone: "fail" as const },
    ]),
  ];
  const shown = Math.ceil(progress * lines.length);
  return (
    <g>
      <Label x={14} y={16} anchor="start" size={11} weight={600} tone="on">
        {copy.lint.title}
      </Label>
      <rect x={10} y={30} width={WIDTH - 20} height={150} rx={6} fill={PAPER} stroke={WIRE} />
      {lines.slice(0, shown).map((line, index) => (
        <Label
          key={index}
          x={20}
          y={46 + index * 18}
          anchor="start"
          size={8.5}
          mono
          tone={line.tone}
        >
          {line.text}
        </Label>
      ))}
      {ended ? <Outcome text={copy.lint.outcome} tone="fail" /> : null}
    </g>
  );
}

function CostScene({
  copy,
  progress,
  ended,
}: {
  readonly copy: Copy;
  readonly progress: number;
  readonly ended: boolean;
}) {
  const metrics = ["types", "mappers", "lines", "files"] as const;
  const x0 = 96;
  const span = 170;
  const grow = Math.min(1, progress / 0.8);
  return (
    <g>
      <Label x={14} y={16} anchor="start" size={11} weight={600} tone="on">
        {copy.cost.title}
      </Label>
      {metrics.map((metric, index) => {
        const y = 44 + index * 38;
        const max = Math.max(SIZE.layered[metric], SIZE.clean[metric], 1);
        return (
          <g key={metric}>
            <Label x={x0 - 8} y={y + 5} anchor="end" size={10}>
              {copy.cost.metrics[metric]}
            </Label>
            {(["layered", "clean"] as const).map((variant, row) => {
              const value = SIZE[variant][metric];
              const w = (value / max) * span * grow;
              const by = y + row * 12;
              return (
                <g key={variant}>
                  <rect
                    x={x0}
                    y={by - 4.5}
                    width={Math.max(w, 1.5)}
                    height={9}
                    rx={2}
                    fill={variant === "clean" ? toneColor("block") : toneColor("idle")}
                  />
                  {grow >= 1 ? (
                    <Label
                      x={x0 + w + 6}
                      y={by}
                      anchor="start"
                      size={8.5}
                      mono
                      tone={variant === "clean" ? "block" : "on"}
                    >
                      {`${copy.cost[variant]} ${value}`}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {ended ? <Outcome text={copy.cost.outcome} tone="block" /> : null}
    </g>
  );
}
