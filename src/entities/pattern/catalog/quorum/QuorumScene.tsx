import { COPY } from "@/entities/pattern/catalog/quorum/copy";
import {
  answeredAt,
  SCENE_TIMING,
  SCENES,
  shortAnswer,
  stepAt,
  type GridScene,
  type NodeScene,
  type SceneId,
} from "@/entities/pattern/catalog/quorum/simulation";
import { isCoordinator, nodeTone, nodeX } from "@/entities/pattern/catalog/quorum/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, PAPER, ROLE_FILL, STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const NODE_Y = 80;
const NODE_W = 72;
const NODE_H = 46;
const CLIENT_Y = 170;
const REQUEST_Y = 202;
const FOOT_Y = 228;

/** One chapter's scene: nodes with one request per frame, or a grid of recorded answers. */
export function QuorumScene({ scene: id }: { readonly scene: SceneId }) {
  const scene = SCENES[id];
  return scene.kind === "nodes" ? <NodesScene scene={scene} /> : <GridView scene={scene} />;
}

function NodesScene({ scene }: { readonly scene: NodeScene }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const count = scene.frames.length;
  const frame = scene.frames[stepAt(count, elapsed)]!;
  const answered = answeredAt(count, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;
  const request = frame.request;
  const xs = frame.nodes.map((_, index) => nodeX(index, frame.nodes.length, 70, 282));
  const xOf = (id: string) => xs[frame.nodes.findIndex((node) => node.id === id)]!;
  const targets = request ? (request.touches.length > 0 ? request.touches : [request.via]) : [];
  const requestTone = request && answered ? request.tone : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene.id]}
      </Label>

      {frame.splitAfter !== undefined ? (
        <line
          x1={(xs[frame.splitAfter - 1]! + xs[frame.splitAfter]!) / 2}
          x2={(xs[frame.splitAfter - 1]! + xs[frame.splitAfter]!) / 2}
          y1={40}
          y2={140}
          stroke={STATE.block.strong}
          strokeWidth={1.4}
          strokeDasharray="4 3"
        />
      ) : null}

      {targets.map((target) => (
        <line
          key={`wire-${target}`}
          x1={WIDTH / 2}
          y1={CLIENT_Y - 12}
          x2={xOf(target)}
          y2={NODE_Y + NODE_H / 2}
          stroke={toneColor(requestTone === "on" ? "on" : requestTone)}
          strokeWidth={target === request?.via ? 1.6 : 1}
          strokeDasharray={target === request?.via ? undefined : "3 2"}
        />
      ))}

      {frame.nodes.map((node, index) => {
        const tone = nodeTone(node, request, answered);
        const x = xs[index]!;
        const fill = tone === "idle" ? GRID : tone === "on" ? ROLE_FILL.store : STATE[tone].soft;
        const stroke = tone === "idle" ? FAINT : toneColor(tone);
        return (
          <g key={node.id} opacity={node.state === "down" ? 0.75 : 1}>
            <rect
              x={x - NODE_W / 2}
              y={NODE_Y - NODE_H / 2}
              width={NODE_W}
              height={NODE_H}
              rx={8}
              fill={fill}
              stroke={stroke}
              strokeWidth={isCoordinator(node, request) ? 2 : 1.2}
              strokeDasharray={node.state === "down" ? "4 3" : undefined}
            />
            <Label x={x} y={NODE_Y - 11} size={10} mono weight={650}>
              {node.id}
            </Label>
            <Label
              x={x}
              y={NODE_Y + 8}
              size={14}
              mono
              weight={700}
              tone={node.value === undefined ? "idle" : tone === "idle" ? "idle" : "on"}
            >
              {node.value ?? "-"}
            </Label>
            {node.state !== "up" ? (
              <Label
                x={x}
                y={NODE_Y - NODE_H / 2 - 9}
                size={9.5}
                tone={node.state === "cut" ? "block" : "idle"}
              >
                {copy.state[node.state]}
              </Label>
            ) : null}
            {node.hint ? (
              <Label x={x} y={NODE_Y - NODE_H / 2 - 9} size={9.5} mono weight={650} tone="block">
                {copy.hint(node.hint)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <rect
        x={WIDTH / 2 - 38}
        y={CLIENT_Y - 12}
        width={76}
        height={24}
        rx={6}
        fill={ROLE_FILL.client}
        stroke={WIRE}
        strokeWidth={1.2}
      />
      <Label x={WIDTH / 2} y={CLIENT_Y} size={10} weight={600}>
        {copy.client}
      </Label>

      {request ? (
        <Label
          x={WIDTH / 2}
          y={REQUEST_Y}
          size={10.5}
          mono
          weight={650}
          tone={answered ? requestTone : "on"}
        >
          {answered ? `${request.label}: ${shortAnswer(request.answer)}` : request.label}
        </Label>
      ) : null}

      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y}
          anchor="end"
          size={11.5}
          weight={700}
          tone={scene.id === "overlap" ? "probe" : "fail"}
        >
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </Diagram>
  );
}

const COLUMN_X = [140, 216, 292] as const;
const ROW_Y = [74, 114, 154] as const;
const CELL_W = 70;
const CELL_H = 28;

function GridView({ scene }: { readonly scene: GridScene }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const shown = stepAt(scene.rows.length + 1, elapsed);
  const ended = elapsed >= SCENE_TIMING.playMs;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene.id]}
      </Label>
      <Label x={8} y={42} anchor="start" size={10} weight={600}>
        {copy.gridCorner[scene.id]}
      </Label>
      {scene.columns.map((column, index) => (
        <Label key={column} x={COLUMN_X[index]!} y={42} size={10} mono weight={650}>
          {copy.column[column]}
        </Label>
      ))}
      {scene.rows.map((row, rowIndex) => {
        const y = ROW_Y[rowIndex]!;
        const visible = rowIndex < shown;
        return (
          <g key={row.label}>
            <Label x={8} y={y} anchor="start" size={11} mono weight={650}>
              {copy.rowLabel[scene.id]!(row.label)}
            </Label>
            {row.cells.map((cell, index) => {
              const x = COLUMN_X[index]!;
              const empty = cell.text === "";
              const tone = cell.tone === "on" ? undefined : cell.tone;
              return (
                <g key={`${row.label}-${index}`}>
                  <rect
                    x={x - CELL_W / 2}
                    y={y - CELL_H / 2}
                    width={CELL_W}
                    height={CELL_H}
                    rx={5}
                    fill={!visible || empty ? PAPER : tone ? STATE[tone].soft : PAPER}
                    stroke={!visible || empty ? GRID : tone ? STATE[tone].strong : toneColor("on")}
                    strokeWidth={1}
                  />
                  {visible && !empty ? (
                    <Label x={x} y={y} size={9.5} mono weight={650} tone={cell.tone}>
                      {cell.text}
                    </Label>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={FOOT_Y} anchor="end" size={11.5} weight={700} tone="fail">
          {copy.outcome[scene.id]}
        </Label>
      ) : null}
    </Diagram>
  );
}
