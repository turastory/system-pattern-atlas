import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/symptom-based-alerting/copy";
import {
  between,
  type Incident,
  INCIDENTS,
  type Kind,
  KINDS,
  PAGE_COUNT,
  PAGES,
  type Point,
  SCENE_TIMING,
  type SceneId,
  SERIES,
  THRESHOLD,
  USERS,
  WINDOW,
} from "@/entities/pattern/catalog/symptom-based-alerting/simulation";
import {
  axisX,
  BAND,
  CAUSE,
  GUIDE,
  OVER,
  pct,
  SYMPTOM,
  UNDER,
} from "@/entities/pattern/catalog/symptom-based-alerting/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const PLOT0 = 96;
const ROW_H = 18;
const GAP = 25;

type Copy = (typeof COPY)["ko" | "en"];

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

interface LineRow {
  readonly label: string;
  readonly points: readonly Point[];
  readonly max: number;
  readonly threshold?: number;
  readonly extra?: readonly Point[];
}

/** Chapters 1 to 3: what users got, one or two cause metrics, and which pages fired. */
function PanelScene({
  copy,
  incident,
  scene,
  rows,
  progress,
}: {
  copy: Copy;
  incident: Incident;
  scene: SceneId;
  rows: readonly LineRow[];
  progress: number;
}) {
  const [a, b] = WINDOW[incident];
  const from = a - 20;
  const to = b + 30;
  const now = from + progress * (to - from);
  const x = (s: number) => axisX(s, from, to, PLOT0, X1);
  const top0 = 24;
  const fireTop = top0 + rows.length * GAP;
  const bottom = fireTop + 2 * 14;
  const pages = PAGES.filter((page) => page.incident === incident);
  return (
    <Frame copy={copy} scene={scene} height={bottom + 50}>
      <rect x={x(a)} y={top0 - 4} width={x(b) - x(a)} height={bottom - top0} fill={BAND} />
      {rows.map((row, i) => {
        const top = top0 + i * GAP;
        const y = (v: number) => top + ROW_H - Math.min(1, v / row.max) * ROW_H;
        const lines = (points: readonly Point[], color?: string) => {
          const shown = between(points, from, Math.min(to, now)).filter((p) =>
            Number.isFinite(p.v),
          );
          return shown
            .slice(1)
            .map((p, k) => (
              <line
                key={p.s}
                x1={x(shown[k]!.s)}
                x2={x(p.s)}
                y1={y(shown[k]!.v)}
                y2={y(p.v)}
                stroke={
                  color ?? (row.threshold !== undefined && p.v > row.threshold ? OVER : UNDER)
                }
                strokeWidth={1.3}
              />
            ));
        };
        return (
          <g key={row.label}>
            <Label x={X0} y={top + 9} anchor="start" size={8.5} mono tone="on">
              {row.label}
            </Label>
            <line
              x1={PLOT0}
              x2={X1}
              y1={top + ROW_H}
              y2={top + ROW_H}
              stroke={WIRE}
              strokeWidth={0.6}
            />
            {row.threshold === undefined ? null : (
              <line
                x1={PLOT0}
                x2={X1}
                y1={y(row.threshold)}
                y2={y(row.threshold)}
                stroke={GUIDE}
                strokeWidth={0.8}
                strokeDasharray="3 2"
              />
            )}
            {row.extra ? lines(row.extra, GUIDE) : null}
            {lines(row.points)}
          </g>
        );
      })}
      {KINDS.map((kind, i) => {
        const top = fireTop + i * 14;
        return (
          <g key={kind}>
            <Label x={X0} y={top + 4.5} anchor="start" size={8.5} mono tone="on">
              {kind === "cause" ? copy.causePage : copy.symptomPage}
            </Label>
            <rect x={PLOT0} y={top} width={X1 - PLOT0} height={9} fill="#f3f4f6" />
            {pages
              .filter((page) => page.kind === kind && page.from <= now)
              .map((page) => (
                <rect
                  key={page.alert}
                  x={x(page.from)}
                  y={top}
                  width={x(Math.min(page.to, now)) - x(page.from)}
                  height={9}
                  fill={kind === "cause" ? CAUSE : SYMPTOM}
                />
              ))}
          </g>
        );
      })}
      {[a, b].map((s) => (
        <Label key={s} x={x(s)} y={bottom + 4} size={8.5} mono>
          {copy.axisS(s)}
        </Label>
      ))}
      {progress >= 1 ? (
        <g>
          <Label
            x={X0}
            y={bottom + 22}
            anchor="start"
            size={9}
            mono
            weight={700}
            tone={pages.length ? (pages[0]!.kind === "cause" ? "block" : "fail") : "idle"}
          >
            {pages.length
              ? pages.map((page) => copy.paged(page.alert, page.from - a)).join(", ")
              : copy.noPage}
          </Label>
          <Label
            x={X0}
            y={bottom + 38}
            anchor="start"
            size={9}
            mono
            tone={USERS[incident].bad ? "fail" : "probe"}
          >
            {copy.usersBad(USERS[incident].bad, USERS[incident].sent)}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

const USER_ROWS = (copy: Copy): LineRow[] => [
  {
    label: copy.userErrors,
    points: SERIES.errorRatio,
    max: 0.35,
    threshold: THRESHOLD.errorRatio,
  },
  { label: copy.userP99, points: SERIES.p99, max: 0.3, threshold: THRESHOLD.p99 },
];

/** Chapter 4: per incident, what users got and how many pages of each kind. */
function MatrixScene({ copy, progress }: { copy: Copy; progress: number }) {
  const C0 = 116;
  const top = 48;
  const RH = 28;
  const cols = [
    { key: "users", x: C0 + 50 },
    { key: "cause", x: C0 + 140 },
    { key: "symptom", x: C0 + 200 },
  ] as const;
  return (
    <Frame copy={copy} scene="matrix" height={top + INCIDENTS.length * RH + 4}>
      {cols.map((col) => (
        <Label key={col.key} x={col.x} y={top - 20} size={9} mono weight={700} tone="on">
          {copy.columns[col.key]}
        </Label>
      ))}
      {INCIDENTS.map((incident, i) => {
        if (progress < i / INCIDENTS.length) return null;
        const y = top + i * RH;
        const users = USERS[incident];
        const cell = (kind: Kind) => PAGE_COUNT[incident][kind];
        const isHurt = users.bad > 0;
        return (
          <g key={incident}>
            <Label x={X0} y={y + 4} anchor="start" size={9} mono tone="on">
              {copy.incident[incident]}
            </Label>
            <rect
              x={cols[0].x - 44}
              y={y - 11}
              width={88}
              height={22}
              rx={2}
              fill={isHurt ? "#fde8e8" : "#eef4fb"}
            />
            <Label
              x={cols[0].x}
              y={y + 4}
              size={9}
              mono
              weight={700}
              tone={isHurt ? "fail" : "probe"}
            >
              {pct(users.bad / users.sent)}
            </Label>
            {(["cause", "symptom"] as const).map((kind) => {
              const n = cell(kind);
              const cx = (kind === "cause" ? cols[1] : cols[2]).x;
              const isRight = n > 0 === isHurt;
              return (
                <g key={kind}>
                  <rect
                    x={cx - 26}
                    y={y - 11}
                    width={52}
                    height={22}
                    rx={2}
                    fill={n === 0 ? "#f3f4f6" : isRight ? "#fde8e8" : "#fdf1dc"}
                  />
                  <Label
                    x={cx}
                    y={y + 4}
                    size={9}
                    mono
                    weight={n ? 700 : 400}
                    tone={n === 0 ? "idle" : isRight ? "fail" : "block"}
                  >
                    {String(n)}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its view of the recorded run. */
export function SymptomScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "matrix") return <MatrixScene copy={copy} progress={progress} />;
  const rows: Record<Exclude<SceneId, "matrix">, LineRow[]> = {
    cpu: [
      ...USER_ROWS(copy),
      {
        label: copy.cpu(copy.replica(1)),
        points: SERIES.cpu["sa-app-1"]!,
        max: 1,
        threshold: THRESHOLD.cpu,
      },
    ],
    replica: [
      ...USER_ROWS(copy),
      { label: copy.up(copy.replica(2)), points: SERIES.up["sa-app-2"]!, max: 1.2 },
      {
        label: copy.served(copy.replica(1)),
        points: SERIES.served["sa-app-1"]!,
        max: 60,
        extra: SERIES.served["sa-app-3"],
      },
    ],
    dep: [
      ...USER_ROWS(copy),
      { label: copy.up(copy.dep), points: SERIES.up["sa-dep"]!, max: 1.2 },
      {
        label: copy.cpu(copy.replica(1)),
        points: SERIES.cpu["sa-app-1"]!,
        max: 1,
        threshold: THRESHOLD.cpu,
      },
    ],
  };
  return (
    <PanelScene copy={copy} incident={scene} scene={scene} rows={rows[scene]} progress={progress} />
  );
}
