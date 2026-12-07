import { COPY } from "@/entities/pattern/catalog/layered-architecture/copy";
import {
  GRADES,
  outcomeOf,
  SCENES,
  stateAt,
  type Box,
  type Scene,
  type SceneId,
} from "@/entities/pattern/catalog/layered-architecture/simulation";
import { BANDS } from "@/entities/pattern/catalog/layered-architecture/simulation";
import {
  bandY,
  layout,
  momentAt,
  pathPoints,
  playMs,
  type Frame,
} from "@/entities/pattern/catalog/layered-architecture/stage";
import { useLocale } from "@/shared/i18n/locale";
import type { Point } from "@/shared/sim/geometry";
import { Diagram, Label, Lane, Packet } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, STATE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const HOLD_MS = 1_800;
const FRAME: Frame = { x: 92, w: 250, top: 40, bandH: 36, gap: 10, dbW: 76 };

const ROLE: Record<Box["band"], Role> = {
  presentation: "client",
  business: "service",
  data: "store",
  db: "store",
};

/**
 * The packet's place at share `t` of a call. pathPoints alternates a box's bottom and the next
 * box's top; the packet moves only along those gaps and jumps across each box, so it never
 * crosses a box's text.
 */
function gapPoints(points: readonly Point[], t: number): Point[] {
  const gaps: [Point, Point][] = [];
  for (let i = 0; i + 1 < points.length; i += 2) {
    const a = points[i];
    const b = points[i + 1];
    if (a && b) gaps.push([a, b]);
  }
  const length = (g: [Point, Point]) => Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]);
  const total = gaps.reduce((sum, g) => sum + length(g), 0);
  let left = Math.min(1, Math.max(0, t)) * total;
  for (const g of gaps) {
    const l = length(g);
    if (left <= l || g === gaps.at(-1)) {
      const k = l === 0 ? 0 : Math.min(1, left / l);
      return [[g[0][0] + (g[1][0] - g[0][0]) * k, g[0][1] + (g[1][1] - g[0][1]) * k]];
    }
    left -= l;
  }
  return [[0, 0]];
}

/** One chapter's scene: a fixed run of beats over the layers, one beat at a time. */
export function LayeredArchitectureScene({ scene: id }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const scene: Scene = SCENES[id];
  const length = playMs(scene);
  const time = useLoopTime(length + HOLD_MS, length);
  const moment = momentAt(scene, Math.min(time, length));
  const ended = time >= length;
  const state = stateAt(scene, moment.done);
  const current = moment.current ? scene.beats[moment.current.index] : undefined;
  const rects = layout(scene, FRAME);
  const name = (boxId: string) => copy.box[boxId] ?? copy.method[boxId] ?? boxId;
  const outcome = outcomeOf(id);

  const caption = (() => {
    if (ended || !current) return null;
    switch (current.kind) {
      case "call": {
        if (current.method) return copy.steps.method(current.method.id, current.method.pass);
        if (current.path[1] === "repository" && current.path[0] === "controller")
          return copy.steps.skip;
        if (id === "ripple") return copy.steps.newField;
        return copy.steps.call(name(current.path[0] ?? ""), current.grade?.value);
      }
      case "change":
        return copy.steps.change(name(current.box));
      case "edit":
        return copy.steps.edit(current.box);
      case "import":
        return copy.steps.import;
      case "check":
        return copy.steps.check[current.tool](current.caught);
    }
  })();

  const counter =
    id === "closed"
      ? copy.counter.closed(Object.values(state.methods).filter(Boolean).length, scene.beats.length)
      : id === "open"
        ? copy.counter.open(state.skips)
        : id === "ripple"
          ? copy.counter.ripple(state.edited.length)
          : null;

  const toneOf = (item: Box): Tone | undefined => {
    if (state.edited.includes(item.id) || state.changed.includes(item.id)) return "probe";
    if (state.imports.some((edge) => edge.from === item.id)) return "fail";
    const pass = state.methods[item.id];
    if (pass === true) return "block";
    return undefined;
  };
  const ruleAt = (boxId: string) =>
    (id === "mixed" && boxId !== "db") || (id === "layered" && boxId === "service");

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={9.5} weight={600} tone="on" mono>
        {copy.setup[id]}
      </Label>
      {caption ? (
        <Label x={10} y={25} anchor="start" size={10}>
          {caption}
        </Label>
      ) : null}
      {BANDS.filter((band) => band !== "db").map((band) => {
        const y = bandY(FRAME, band);
        return (
          <g key={band}>
            <rect
              x={FRAME.x - 4}
              y={y - 3}
              width={FRAME.w + 8}
              height={FRAME.bandH + 6}
              rx={5}
              fill={GRID}
              opacity={0.35}
            />
            <Label x={FRAME.x - 10} y={y + FRAME.bandH / 2} anchor="end" size={10}>
              {copy.band[band]}
            </Label>
          </g>
        );
      })}
      {state.imports.map((edge) => {
        const from = rects[edge.from];
        const to = rects[edge.to];
        if (!from || !to) return null;
        return (
          <Lane
            key={`${edge.from}-${edge.to}`}
            points={[
              [from.x + from.w, from.y + from.h / 2],
              [WIDTH - 4, from.y + from.h / 2],
              [WIDTH - 4, to.y + to.h / 2],
              [to.x + to.w + 1, to.y + to.h / 2],
            ]}
            tone="fail"
            weight={1.6}
            dashed
          />
        );
      })}
      {scene.boxes.map((item) => {
        const rect = rects[item.id];
        if (!rect) return null;
        const tone = toneOf(item);
        const stroke = tone && tone !== "on" && tone !== "idle" ? STATE[tone].strong : INK;
        const fill =
          tone && tone !== "on" && tone !== "idle" ? STATE[tone].soft : ROLE_FILL[ROLE[item.band]];
        const grade = state.grades[item.id];
        const cx = rect.x + rect.w / 2;
        const small = item.cols > 3;
        const tall = (item.span ?? 1) > 1;
        const labelY = small
          ? rect.y + 12
          : tall
            ? rect.y + 14
            : grade
              ? rect.y + rect.h / 2
              : ruleAt(item.id)
                ? rect.y + 13
                : rect.y + rect.h / 2;
        return (
          <g key={item.id}>
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              rx={5}
              fill={fill}
              stroke={stroke}
              strokeWidth={tone ? 1.6 : 1.1}
            />
            <Label
              x={grade && !tall ? cx - 14 : cx}
              y={labelY}
              size={small ? 8.5 : 9.5}
              weight={600}
              tone="on"
              mono={item.label.endsWith(".ts") || small}
            >
              {name(item.id)}
            </Label>
            {small && state.methods[item.id] === true ? (
              <Label x={cx} y={rect.y + rect.h - 9} size={7.5} tone="block">
                {copy.pass}
              </Label>
            ) : null}
            {ruleAt(item.id) ? (
              <Label
                x={cx}
                y={tall ? rect.y + 26 : rect.y + rect.h - 11}
                size={8.5}
                mono
                tone={state.changed.includes(item.id) ? "probe" : "idle"}
              >
                {`${copy.ruleTag}: ${copy.rule(state.changed.includes(item.id) ? GRADES.newGoldAt : 1000)}`}
              </Label>
            ) : null}
            {tall ? (
              <Label x={cx} y={rect.y + 56} size={8.5} mono tone="idle">
                {copy.sqlTag}
              </Label>
            ) : null}
            {grade ? (
              <Label
                x={tall ? cx : rect.x + rect.w - 8}
                y={tall ? rect.y + rect.h - 14 : rect.y + rect.h / 2}
                anchor={tall ? "middle" : "end"}
                size={9.5}
                weight={700}
                mono
                tone={ended && outcome === "mismatch" ? "fail" : "on"}
              >
                {grade}
              </Label>
            ) : null}
          </g>
        );
      })}
      {current?.kind === "call" && moment.current ? (
        <Packet
          points={gapPoints(pathPoints(scene, FRAME, current.path), moment.current.t)}
          t={0}
          r={4}
        />
      ) : null}
      {state.checks.map((check, i) => (
        <Label
          key={check.tool}
          x={14}
          y={180 + i * 14}
          anchor="start"
          size={9.5}
          mono
          tone={check.caught ? "fail" : "block"}
        >
          {copy.steps.check[check.tool as keyof typeof copy.steps.check](check.caught)}
        </Label>
      ))}
      {counter ? (
        <Label x={10} y={HEIGHT - 32} anchor="start" size={10} mono tone="on">
          {counter}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 12}
          anchor="end"
          size={11.5}
          weight={700}
          tone={
            outcome === "mismatch" || outcome === "rippled" || outcome === "pass-through"
              ? "block"
              : "probe"
          }
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}
