/*
 * Visual primitives shared by simulations and thumbnails (D-009): node and packet flow,
 * state machine, metric chart, outcome strip and transaction lanes. They draw what a model
 * computed and hold no state of their own. Default Tailwind palette, light only.
 */

export type Tone = "ok" | "fail" | "reject" | "idle" | "warn";

export const TONE_FILL: Record<Tone, string> = {
  ok: "#10b981",
  fail: "#f43f5e",
  reject: "#94a3b8",
  idle: "#e2e8f0",
  warn: "#f59e0b",
};

/* ---------- State machine ---------- */

export interface StateNode {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  /** Color while this state is current. */
  readonly tone?: Tone;
}

export interface StateEdge {
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  /** Bend the edge sideways so two edges between the same nodes don't overlap. */
  readonly bend?: number;
}

export function StateMachine({
  nodes,
  edges,
  current,
  width,
  height,
  nodeWidth = 76,
  nodeHeight = 26,
  fontSize = 11,
  title,
}: {
  readonly nodes: readonly StateNode[];
  readonly edges: readonly StateEdge[];
  readonly current: string;
  readonly width: number;
  readonly height: number;
  readonly nodeWidth?: number;
  readonly nodeHeight?: number;
  readonly fontSize?: number;
  readonly title?: string;
}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={title}>
      <defs>
        <marker
          id="sm-arrow"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M0 0L8 4L0 8Z" fill="#64748b" />
        </marker>
      </defs>
      {edges.map((edge) => {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) return null;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.hypot(dx, dy) || 1;
        const ux = dx / length;
        const uy = dy / length;
        // Leave the node boxes: trim by the half-size along the edge direction.
        const trim = (Math.abs(ux) * nodeWidth) / 2 + (Math.abs(uy) * nodeHeight) / 2 + 2;
        const bend = edge.bend ?? 0;
        // Bent edges leave and enter a little to one side, so two edges between the same
        // nodes (one each way) don't share their end points.
        const shift = Math.sign(bend) * 5;
        const x1 = from.x + ux * trim - uy * shift;
        const y1 = from.y + uy * trim + ux * shift;
        const x2 = to.x - ux * trim - uy * shift;
        const y2 = to.y - uy * trim + ux * shift;
        const cx = (x1 + x2) / 2 - uy * bend;
        const cy = (y1 + y2) / 2 + ux * bend;
        // The curve's midpoint, pushed a little further out on the side the edge bends to
        // (above the line when straight).
        const side = bend === 0 ? -1 : Math.sign(bend);
        const outX = -uy * side;
        const outY = ux * side;
        const labelX = ((x1 + x2) / 2 + cx) / 2 + outX * 6;
        const labelY = ((y1 + y2) / 2 + cy) / 2 + outY * 8;
        const anchor = outX > 0.3 ? "start" : outX < -0.3 ? "end" : "middle";
        return (
          <g key={`${edge.from}-${edge.to}`}>
            <path
              d={`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.2"
              markerEnd="url(#sm-arrow)"
            />
            {edge.label ? (
              <text
                x={labelX}
                y={labelY + fontSize / 3}
                textAnchor={anchor}
                fontSize={fontSize - 2}
                fill="#64748b"
              >
                {edge.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {nodes.map((node) => {
        const active = node.id === current;
        return (
          <g key={node.id} data-state={node.id} data-current={active || undefined}>
            <rect
              x={node.x - nodeWidth / 2}
              y={node.y - nodeHeight / 2}
              width={nodeWidth}
              height={nodeHeight}
              rx="6"
              fill={active ? TONE_FILL[node.tone ?? "ok"] : "#ffffff"}
              stroke={active ? "none" : "#cbd5e1"}
            />
            <text
              x={node.x}
              y={node.y + fontSize / 3}
              textAnchor="middle"
              fontSize={fontSize}
              fontWeight={active ? 700 : 500}
              fill={active ? "#ffffff" : "#334155"}
            >
              {node.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- Node and packet flow ---------- */

export interface FlowNode {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  /** Short status under the label, e.g. "OPEN". */
  readonly badge?: string;
  readonly badgeTone?: Tone;
}

export interface Packet {
  readonly id: number;
  readonly from: string;
  readonly to: string;
  /** 0 at `from`, 1 at `to`. */
  readonly progress: number;
  readonly tone: Tone;
}

export function FlowRow({
  nodes,
  packets,
  width,
  height,
  y,
  nodeWidth = 70,
  nodeHeight = 30,
  fontSize = 11,
  title,
}: {
  readonly nodes: readonly FlowNode[];
  readonly packets: readonly Packet[];
  readonly width: number;
  readonly height: number;
  readonly y: number;
  readonly nodeWidth?: number;
  readonly nodeHeight?: number;
  readonly fontSize?: number;
  readonly title?: string;
}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={title}>
      {nodes.slice(1).map((node, index) => {
        const previous = nodes[index];
        if (!previous) return null;
        return (
          <line
            key={node.id}
            x1={previous.x + nodeWidth / 2}
            x2={node.x - nodeWidth / 2}
            y1={y}
            y2={y}
            stroke="#cbd5e1"
            strokeDasharray="3 3"
          />
        );
      })}
      {packets.map((packet) => {
        const from = byId.get(packet.from);
        const to = byId.get(packet.to);
        if (!from || !to) return null;
        const start = from.x + (Math.sign(to.x - from.x) * nodeWidth) / 2;
        const end = to.x - (Math.sign(to.x - from.x) * nodeWidth) / 2;
        const x = start + (end - start) * packet.progress;
        return (
          <circle
            key={packet.id}
            cx={x}
            cy={y}
            r={fontSize / 3 + 1}
            fill={TONE_FILL[packet.tone]}
          />
        );
      })}
      {nodes.map((node) => (
        <g key={node.id}>
          <rect
            x={node.x - nodeWidth / 2}
            y={y - nodeHeight / 2}
            width={nodeWidth}
            height={nodeHeight}
            rx="6"
            fill="#ffffff"
            stroke="#94a3b8"
          />
          <text
            x={node.x}
            y={y + fontSize / 3}
            textAnchor="middle"
            fontSize={fontSize}
            fill="#0f172a"
          >
            {node.label}
          </text>
          {node.badge ? (
            <g>
              <rect
                x={node.x - nodeWidth / 2}
                y={y + nodeHeight / 2 + 3}
                width={nodeWidth}
                height={fontSize + 5}
                rx="4"
                fill={TONE_FILL[node.badgeTone ?? "idle"]}
              />
              <text
                x={node.x}
                y={y + nodeHeight / 2 + 3 + fontSize}
                textAnchor="middle"
                fontSize={fontSize - 1}
                fontWeight="700"
                fill="#ffffff"
              >
                {node.badge}
              </text>
            </g>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

/* ---------- Metric chart ---------- */

export interface Series {
  readonly label: string;
  readonly values: readonly number[];
  readonly color: string;
}

export function LineChart({
  series,
  max,
  width,
  height,
  threshold,
  thresholdLabel,
  title,
  fontSize = 10,
}: {
  readonly series: readonly Series[];
  readonly max: number;
  readonly width: number;
  readonly height: number;
  readonly threshold?: number;
  readonly thresholdLabel?: string;
  readonly title?: string;
  readonly fontSize?: number;
}) {
  const points = (values: readonly number[]) => {
    const step = values.length > 1 ? width / (values.length - 1) : 0;
    return values
      .map(
        (value, index) =>
          `${index * step},${height - (Math.min(value, max) / max) * (height - 4) - 2}`,
      )
      .join(" ");
  };
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="img"
      aria-label={title}
      preserveAspectRatio="none"
    >
      <rect x="0" y="0" width={width} height={height} fill="#ffffff" />
      {threshold !== undefined ? (
        <g>
          <line
            x1="0"
            x2={width}
            y1={height - (threshold / max) * (height - 4) - 2}
            y2={height - (threshold / max) * (height - 4) - 2}
            stroke="#f59e0b"
            strokeDasharray="4 3"
          />
          {thresholdLabel ? (
            <text
              x={width - 4}
              y={height - (threshold / max) * (height - 4) - 5}
              textAnchor="end"
              fontSize={fontSize}
              fill="#b45309"
            >
              {thresholdLabel}
            </text>
          ) : null}
        </g>
      ) : null}
      {series.map((item) => (
        <polyline
          key={item.label}
          points={points(item.values)}
          fill="none"
          stroke={item.color}
          strokeWidth="1.6"
        />
      ))}
    </svg>
  );
}

/* ---------- Outcome strip (sliding window, queue slots) ---------- */

export function OutcomeStrip({
  outcomes,
  slots,
  size = 12,
  gap = 2,
  title,
}: {
  readonly outcomes: readonly Tone[];
  /** Total slots drawn; empty slots show as idle. */
  readonly slots: number;
  readonly size?: number;
  readonly gap?: number;
  readonly title?: string;
}) {
  const width = slots * (size + gap) - gap;
  return (
    <svg viewBox={`0 0 ${width} ${size}`} width={width} height={size} role="img" aria-label={title}>
      {Array.from({ length: slots }, (_, index) => (
        <rect
          key={index}
          x={index * (size + gap)}
          y="0"
          width={size}
          height={size}
          rx="2"
          fill={TONE_FILL[outcomes[index] ?? "idle"]}
        />
      ))}
    </svg>
  );
}

/* ---------- Transaction lanes ---------- */

export interface LaneStep {
  /** Which lane (e.g. "T1"). */
  readonly lane: string;
  readonly text: string;
  readonly tone?: Tone;
}

export function Lanes({
  lanes,
  steps,
  current,
  title,
}: {
  readonly lanes: readonly { readonly id: string; readonly label: string }[];
  /** Steps in time order; each takes one row. */
  readonly steps: readonly LaneStep[];
  /** Steps with an index below this are done; this one is highlighted. */
  readonly current: number;
  readonly title?: string;
}) {
  return (
    <table aria-label={title} className="w-full table-fixed border-collapse text-[11px]">
      <thead>
        <tr>
          <th className="w-8 py-1 text-left font-normal text-slate-400">#</th>
          {lanes.map((lane) => (
            <th key={lane.id} className="py-1 text-left font-semibold text-slate-700">
              {lane.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {steps.map((step, index) => {
          const state = index < current ? "done" : index === current ? "now" : "later";
          return (
            <tr
              key={index}
              data-step={state}
              className={`border-t border-slate-200 ${state === "later" ? "opacity-35" : ""} ${state === "now" ? "bg-amber-50" : ""}`}
            >
              <td className="py-1 align-top tabular-nums text-slate-400">{index + 1}</td>
              {lanes.map((lane) => (
                <td key={lane.id} className="py-1 pr-2 align-top font-mono text-slate-800">
                  {step.lane === lane.id ? (
                    <span
                      className={
                        step.tone === "fail"
                          ? "text-rose-700"
                          : step.tone === "ok"
                            ? "text-emerald-700"
                            : step.tone === "warn"
                              ? "text-amber-700"
                              : ""
                      }
                    >
                      {step.text}
                    </span>
                  ) : null}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
