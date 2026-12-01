import type { ReactNode } from "react";

import {
  FAINT,
  GRID,
  INK,
  MUTED,
  PAPER,
  STATE,
  toneColor,
  toneInk,
  WIRE,
  type Tone,
} from "@/shared/sim/palette";

/*
 * What a user sees: a page drawn as a small browser frame whose blocks are the parts it is built
 * from. A block in a state tone came from somewhere other than its live source (a stale copy, a
 * fixed default); a missing block is a dashed empty slot; a failed page shows an error instead
 * of its blocks. Graceful Degradation is the reference.
 */

/** Block shapes: `hero` (image, title, price, button), `lines` (text rows), `tiles` (cards). */
export type PageBlockShape = "hero" | "lines" | "tiles";

export interface PageBlock {
  readonly shape: PageBlockShape;
  /** Share of the content height. */
  readonly weight: number;
  /** `on`: the normal content. A state tone colours it. */
  readonly tone: Tone;
  /** Left out of the page: drawn as a dashed empty slot. */
  readonly missing?: boolean;
  /** Short mono tag at the block's top right, e.g. where the content came from. */
  readonly tag?: ReactNode;
}

export function PageFrame({
  x,
  y,
  w,
  h,
  blocks,
  loading,
  error,
  tagSize = 9,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly blocks: readonly PageBlock[];
  /** Share (0 to 1) of a load still running, as a bar under the frame's top bar. */
  readonly loading?: number;
  /** The page failed: an error mark and this text replace the blocks, the frame turns `fail`. */
  readonly error?: ReactNode;
  readonly tagSize?: number;
}) {
  const bar = Math.max(6, h * 0.075);
  const pad = Math.max(3, w * 0.05);
  const gap = Math.max(2, h * 0.035);
  const top = y + bar + pad;
  const inner = h - bar - pad * 2 - gap * (blocks.length - 1);
  const total = blocks.reduce((sum, block) => sum + block.weight, 0) || 1;
  const failed = error !== undefined;
  const dot = bar * 0.17;

  let cursor = top;
  const placed = blocks.map((block) => {
    const height = (inner * block.weight) / total;
    const at = { block, y: cursor, h: height };
    cursor += height + gap;
    return at;
  });

  return (
    <g data-page={failed ? "failed" : "ok"}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={Math.min(6, w * 0.04)}
        fill={failed ? STATE.fail.soft : PAPER}
        stroke={failed ? STATE.fail.strong : INK}
        strokeWidth={failed ? 1.8 : 1.2}
      />
      <path d={`M${x} ${y + bar}H${x + w}`} stroke={failed ? STATE.fail.strong : WIRE} />
      {[0, 1, 2].map((index) => (
        <circle
          key={index}
          cx={x + bar * 0.55 + index * dot * 3}
          cy={y + bar / 2}
          r={dot}
          fill={FAINT}
        />
      ))}
      {loading !== undefined && loading > 0 ? (
        <rect
          x={x}
          y={y + bar - 1.2}
          width={w * Math.min(1, loading)}
          height={2.4}
          fill={toneColor("on")}
        />
      ) : null}
      {failed ? (
        <PageError x={x + w / 2} y={y + bar + (h - bar) / 2} size={Math.min(w, h - bar)}>
          {error}
        </PageError>
      ) : (
        placed.map(({ block, y: by, h: bh }, index) => (
          <Block
            key={index}
            block={block}
            x={x + pad}
            y={by}
            w={w - pad * 2}
            h={bh}
            tagSize={tagSize}
          />
        ))
      )}
    </g>
  );
}

function PageError({
  x,
  y,
  size,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly children: ReactNode;
}) {
  const r = size * 0.11;
  const s = r * 0.45;
  const text = children !== null && children !== "";
  const cy = text ? y - r * 0.7 : y;
  return (
    <g>
      <circle cx={x} cy={cy} r={r} fill={STATE.fail.strong} />
      <path
        d={`M${x - s} ${cy - s}L${x + s} ${cy + s}M${x + s} ${cy - s}L${x - s} ${cy + s}`}
        stroke={PAPER}
        strokeWidth={Math.max(1.2, r / 5)}
        strokeLinecap="round"
      />
      {text ? (
        <text
          x={x}
          y={cy + r + Math.max(7, size * 0.09)}
          fontSize={Math.max(6, size * 0.065)}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={STATE.fail.ink}
          className="font-mono"
        >
          {children}
        </text>
      ) : null}
    </g>
  );
}

/** Rough width of mono text: Latin characters at 0.62 em, wide (CJK) ones at 1 em. */
function textWidth(text: string, size: number): number {
  let em = 0;
  for (const char of text) em += (char.codePointAt(0) ?? 0) >= 0x2e80 ? 1 : 0.62;
  return em * size;
}
function Block({
  block,
  x,
  y,
  w,
  h,
  tagSize,
}: {
  readonly block: PageBlock;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tagSize: number;
}) {
  const stateTone =
    block.tone === "fail" || block.tone === "block" || block.tone === "probe"
      ? block.tone
      : undefined;
  const state = stateTone !== undefined;
  const fill = stateTone ? STATE[stateTone].soft : GRID;
  const mark = state ? toneColor(block.tone) : FAINT;
  const radius = Math.min(2, h / 6);
  // A tag sits at the block's top right; the marks under it stop short of it or start below it.
  const tagged = block.tag !== undefined && block.tag !== null && !block.missing;
  const tagW = tagged ? textWidth(String(block.tag), tagSize) + 4 : 0;
  const tagBottom = tagged ? tagSize * 1.2 + 2 : 0;

  const content = () => {
    if (block.shape === "hero") {
      const image = Math.min(h, w * 0.38);
      const tx = x + image + w * 0.06;
      const tw = x + w - tx;
      const line = Math.max(1.5, h * 0.1);
      return (
        <>
          <rect x={x} y={y} width={image} height={h} rx={radius} fill={fill} />
          <rect
            x={tx}
            y={y + h * 0.05}
            width={Math.max(line, Math.min(tw * 0.9, x + w - tagW - tx))}
            height={line}
            rx={line / 2}
            fill={INK}
          />
          <rect x={tx} y={y + h * 0.27} width={tw * 0.6} height={line} rx={line / 2} fill={mark} />
          <rect
            x={tx}
            y={y + h * 0.5}
            width={tw * 0.35}
            height={line * 1.2}
            rx={line / 2}
            fill={INK}
          />
          <rect
            x={tx}
            y={y + h * 0.72}
            width={tw * 0.55}
            height={h * 0.28}
            rx={radius}
            fill={INK}
          />
        </>
      );
    }
    if (block.shape === "lines") {
      const rows = 3;
      const line = Math.max(1.2, Math.min(h * 0.13, 4));
      const step = h / rows;
      return Array.from({ length: rows }, (_, index) => (
        <rect
          key={index}
          x={x}
          y={y + step * index + (step - line) / 2}
          width={Math.min(
            w * [0.92, 0.78, 0.55][index]!,
            step * index + (step - line) / 2 < tagBottom ? w - tagW : w,
          )}
          height={line}
          rx={line / 2}
          fill={mark}
        />
      ));
    }
    const count = 3;
    const tileGap = w * 0.05;
    const tile = (w - tileGap * (count - 1)) / count;
    return Array.from({ length: count }, (_, index) => (
      <rect
        key={index}
        x={x + index * (tile + tileGap)}
        y={y + tagBottom}
        width={tile}
        height={h - tagBottom}
        rx={radius}
        fill={fill}
        stroke={state ? toneColor(block.tone) : "none"}
        strokeWidth={0.9}
      />
    ));
  };

  return (
    <g data-block={block.shape} data-tone={block.missing ? "missing" : block.tone}>
      {block.missing ? (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={radius}
          fill="none"
          stroke={WIRE}
          strokeDasharray="3 2"
        />
      ) : (
        content()
      )}
      {block.tag ? (
        <text
          x={x + w - 1}
          y={block.missing ? y + h / 2 : y - tagSize * 0.05}
          fontSize={tagSize}
          fontWeight={600}
          textAnchor="end"
          dominantBaseline={block.missing ? "middle" : "hanging"}
          fill={block.missing ? MUTED : state ? toneInk(block.tone) : MUTED}
          stroke={block.missing ? undefined : PAPER}
          strokeWidth={block.missing ? undefined : 3}
          paintOrder="stroke"
          className="font-mono"
        >
          {block.tag}
        </text>
      ) : null}
    </g>
  );
}
