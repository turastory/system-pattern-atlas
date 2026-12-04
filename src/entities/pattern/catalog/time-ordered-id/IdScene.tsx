import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/time-ordered-id/copy";
import {
  HOLD_MS,
  NODES,
  run,
  stateAt,
  STEP_MS,
  type NodeName,
  type Params,
} from "@/entities/pattern/catalog/time-ordered-id/simulation";
import {
  outcomeOf,
  pageLefts,
  pageOf,
  slotTone,
} from "@/entities/pattern/catalog/time-ordered-id/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Packet } from "@/shared/sim/diagram";
import { FAINT, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 208;
const NODE_X: Record<NodeName, number> = { n1: 62, n2: 176, n3: 290 };
const NODE_Y = 36;
const NODE = { w: 96, h: 26 } as const;
const PAGE = { w: 36, gap: 6, top: 82, slot: 17 } as const;
const FOOT_Y = 178;

/**
 * One fixed run: three nodes make ids in turn, each id travels to the leaf page where its key
 * sorts, and every slot shows the order the id was made in. Slots that jumped ahead of an
 * earlier id turn red when the scheme promises creation order.
 */
export function IdScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const total = trace.ids.length;
  const playMs = total * STEP_MS;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const done = Math.min(total, Math.floor(time / STEP_MS));
  const ended = done >= total;
  const state = stateAt(trace, done);
  const next = ended ? undefined : trace.ids[done];
  const nextState = next ? stateAt(trace, done + 1) : state;
  const capacity = params.pageCapacity;
  const lefts = pageLefts(state.pages.length, PAGE.w, PAGE.gap, WIDTH / 2);
  const nextLefts = pageLefts(nextState.pages.length, PAGE.w, PAGE.gap, WIDTH / 2);
  const shown = next ?? state.last;
  const outcome = outcomeOf(trace, stateAt(trace, total), copy);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} weight={650}>
        {copy.scheme[params.scheme]}
      </Label>
      {NODES.map((node) => {
        const offset = node === "n3" ? params.skewMs : 0;
        const x = NODE_X[node];
        return (
          <g key={node}>
            <rect
              x={x - NODE.w / 2}
              y={NODE_Y - NODE.h / 2}
              width={NODE.w}
              height={NODE.h}
              rx={6}
              fill={ROLE_FILL.service}
              stroke={next?.node === node ? INK : WIRE}
              strokeWidth={next?.node === node ? 1.6 : 1.1}
            />
            <Label
              x={x - NODE.w / 2 + 8}
              y={NODE_Y}
              anchor="start"
              size={11}
              weight={700}
              mono
              tone="on"
            >
              {node}
            </Label>
            <Label
              x={x + NODE.w / 2 - 7}
              y={NODE_Y}
              anchor="end"
              size={9}
              mono
              tone={offset ? "block" : "idle"}
            >
              {copy.clock(offset)}
            </Label>
          </g>
        );
      })}
      {shown ? (
        <Label x={WIDTH - 8} y={12} anchor="end" size={9} mono tone="on">
          {`#${shown.order}: ${params.scheme === "sequence" ? Number(shown.key) : shown.key}`}
        </Label>
      ) : null}
      <Label x={8} y={FOOT_Y} anchor="start" size={9}>
        {copy.index}
      </Label>

      {next ? (
        <Packet
          points={[
            [NODE_X[next.node], NODE_Y + NODE.h / 2 + 4],
            [nextLefts[pageOf(nextState, next.order)]! + PAGE.w / 2, PAGE.top - 6],
          ]}
          t={Math.min(1, (time % STEP_MS) / (STEP_MS * 0.8))}
          r={4.5}
        />
      ) : null}

      {state.pages.map((page, index) => {
        const left = lefts[index]!;
        return (
          <g key={index}>
            <rect
              x={left}
              y={PAGE.top}
              width={PAGE.w}
              height={capacity * PAGE.slot + 6}
              rx={4}
              fill={ROLE_FILL.store}
              stroke={INK}
              strokeWidth={1.1}
            />
            {Array.from({ length: capacity }, (_, slot) => {
              const id = page[slot];
              const y = PAGE.top + 3 + slot * PAGE.slot;
              const tone = id ? slotTone(state, trace, id.order) : "idle";
              return (
                <g key={slot}>
                  <rect
                    x={left + 4}
                    y={y + 1}
                    width={PAGE.w - 8}
                    height={PAGE.slot - 2}
                    rx={2}
                    fill={tone === "fail" ? STATE.fail.soft : PAPER}
                    stroke={tone === "fail" ? STATE.fail.strong : id ? INK : WIRE}
                    strokeWidth={0.8}
                    strokeDasharray={id ? undefined : "2 2"}
                  />
                  {id ? (
                    <text
                      x={left + PAGE.w / 2}
                      y={y + PAGE.slot / 2 + 0.5}
                      fontSize={9}
                      fontWeight={650}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={tone === "fail" ? STATE.fail.ink : INK}
                      className="font-mono tabular-nums"
                    >
                      {id.order}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {state.pages.length === 0 ? (
        <line
          x1={40}
          x2={WIDTH - 40}
          y1={PAGE.top + 30}
          y2={PAGE.top + 30}
          stroke={FAINT}
          strokeDasharray="3 3"
        />
      ) : null}

      {ended ? (
        <Label
          x={WIDTH - 8}
          y={FOOT_Y + 20}
          anchor="end"
          size={11}
          weight={700}
          tone={outcome.tone}
        >
          {outcome.text}
        </Label>
      ) : next ? (
        <Label x={WIDTH - 8} y={FOOT_Y + 20} anchor="end" size={10.5} tone="on">
          {copy.caption(next.node, next.order)}
        </Label>
      ) : null}
    </Diagram>
  );
}
