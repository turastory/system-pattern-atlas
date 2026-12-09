import type { Fn } from "@/entities/pattern/catalog/conways-law/recordedRuns";
import type { EdgeKind, Grouping } from "@/entities/pattern/catalog/conways-law/simulation";
import {
  center,
  edgeEnd,
  edgePath,
  KIND_TONE,
  type Grid,
} from "@/entities/pattern/catalog/conways-law/stage";
import { Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role } from "@/shared/sim/palette";

/* Drawing parts shared by the chapter scenes and the card thumbnail. */

export const TEAM_FILL: readonly Role[] = ["client", "service", "store"];

/** Team bands behind the grid: rows for layer teams, columns for domain teams. */
export function TeamBands({
  grid,
  grouping,
}: {
  readonly grid: Grid;
  readonly grouping: Grouping;
}) {
  const padX = grid.dx / 2 - 4;
  const padY = grid.dy / 2 - 4;
  return (
    <g>
      {[0, 1, 2].map((i) => {
        const x = grouping === "layer" ? grid.x0 - padX : grid.x0 + i * grid.dx - padX;
        const y = grouping === "layer" ? grid.y0 + i * grid.dy - padY : grid.y0 - padY;
        const w = grouping === "layer" ? grid.dx * 2 + padX * 2 : padX * 2;
        const h = grouping === "layer" ? padY * 2 : grid.dy * 2 + padY * 2;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={6}
            fill={ROLE_FILL[TEAM_FILL[i] ?? "worker"]}
            stroke={WIRE}
            strokeWidth={0.8}
          />
        );
      })}
    </g>
  );
}

export function FnNode({
  grid,
  fn,
  label,
  size,
}: {
  readonly grid: Grid;
  readonly fn: Fn;
  readonly label?: string;
  readonly size?: number;
}) {
  const { x, y } = center(grid, fn);
  return (
    <g>
      <rect
        x={x - grid.w / 2}
        y={y - grid.h / 2}
        width={grid.w}
        height={grid.h}
        rx={4}
        fill="var(--color-stage-node, #ffffff)"
        stroke={INK}
        strokeWidth={1}
      />
      {label ? (
        <Label x={x} y={y} size={size} mono tone="on">
          {label}
        </Label>
      ) : null}
    </g>
  );
}

export function DepLine({
  grid,
  dep,
  kind,
  width = 1.6,
}: {
  readonly grid: Grid;
  readonly dep: readonly [Fn, Fn];
  readonly kind: EdgeKind;
  readonly width?: number;
}) {
  const color = kind === "internal" ? INK : toneColor(KIND_TONE[kind]);
  const end = edgeEnd(grid, dep);
  return (
    <g data-kind={kind}>
      <path
        d={edgePath(grid, dep)}
        fill="none"
        stroke={color}
        strokeWidth={kind === "internal" ? width * 0.6 : width}
        strokeDasharray={kind === "mismatch" || kind === "violation" ? "4 3" : undefined}
      />
      <circle cx={end.x} cy={end.y} r={width + 0.6} fill={color} />
    </g>
  );
}
