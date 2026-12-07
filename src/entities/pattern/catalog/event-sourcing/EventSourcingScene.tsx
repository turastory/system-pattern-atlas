import { COPY } from "@/entities/pattern/catalog/event-sourcing/copy";
import {
  eventLabel,
  HOURS,
  outcomeOf,
  simulate,
  type Frame,
  type SceneId,
} from "@/entities/pattern/catalog/event-sourcing/simulation";
import { frameAt, HOLD_MS, playMsOf } from "@/entities/pattern/catalog/event-sourcing/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const CELL_W = 30;
const CELL_H = 36;
const CELL_GAP = 3;
const TAPE_Y = 56;
const STATE_BOX = { x: 14, y: 128, w: 150, h: 46 } as const;

/** One chapter's scene: a fixed run of the event store, one frame per step. */
export function EventSourcingScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const run = simulate(scene);
  const count = run.frames.length;
  const length = playMsOf(count);
  const time = useLoopTime(length + HOLD_MS, length);
  const { index } = frameAt(count, Math.min(time, length));
  const ended = time >= length;
  const frame = run.frames[index] ?? run.frames[0];
  const outcome = outcomeOf(scene, run);
  if (!frame) return null;
  const withWriters = scene === "overwrite" || scene === "conflict";
  const tapeX = withWriters ? 110 : 14;
  const caption = frame.caption.kind === "start" ? copy.start[scene] : copy.caption(frame.caption);
  const current =
    frame.caption.kind === "apply" ||
    frame.caption.kind === "append" ||
    frame.caption.kind === "upcast" ||
    frame.caption.kind === "v1-as-zero"
      ? frame.caption.version
      : null;
  const cellX = (version: number) => tapeX + (version - 1) * (CELL_W + CELL_GAP);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={10} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.setup[scene]}
      </Label>
      {withWriters ? <Writers frame={frame} copy={copy} /> : null}
      {scene === "overwrite" ? (
        <g>
          <rect
            x={150}
            y={TAPE_Y - 6}
            width={130}
            height={48}
            rx={7}
            fill={ROLE_FILL.store}
            stroke={INK}
          />
          <Label x={215} y={TAPE_Y + 8} size={9.5} weight={600} tone="on">
            {copy.row}
          </Label>
          <Label x={215} y={TAPE_Y + 26} size={12} weight={700} mono tone="on">
            {copy.balance(frame.row ?? 0)}
          </Label>
        </g>
      ) : (
        <g>
          <Label x={tapeX} y={TAPE_Y - 22} anchor="start" size={9} weight={600} tone="on">
            {copy.stream}
          </Label>
          {frame.tape.map((event) => {
            const x = cellX(event.version);
            const folded = frame.folded.includes(event.version);
            const bad = frame.misread.includes(event.version);
            const after = frame.cutoff !== null && event.version > frame.cutoff.version;
            return (
              <g key={event.version} opacity={after ? 0.4 : 1} data-tone={bad ? "fail" : undefined}>
                <rect
                  x={x}
                  y={TAPE_Y}
                  width={CELL_W}
                  height={CELL_H}
                  rx={4}
                  fill={bad ? STATE.fail.soft : folded ? ROLE_FILL.service : PAPER}
                  stroke={bad ? STATE.fail.strong : INK}
                  strokeWidth={current === event.version ? 2 : 0.9}
                />
                <Label x={x + CELL_W / 2} y={TAPE_Y + 10} size={8.5} tone="on">
                  {copy.version(event.version)}
                </Label>
                <Label x={x + CELL_W / 2} y={TAPE_Y + 25} size={8.5} weight={600} mono tone="on">
                  {eventLabel(event)}
                </Label>
                {scene === "upcast" ? (
                  <Label
                    x={x + CELL_W / 2}
                    y={TAPE_Y + CELL_H + 10}
                    size={8}
                    mono
                    tone={event.schemaVersion === 1 ? "fail" : "idle"}
                  >
                    {`s${event.schemaVersion}`}
                  </Label>
                ) : null}
                {scene === "temporal" ? (
                  <Label x={x + CELL_W / 2} y={TAPE_Y + CELL_H + 10} size={7.5} mono>
                    {HOURS[event.version - 1] ?? ""}
                  </Label>
                ) : null}
                {frame.snapshots.includes(event.version) ? (
                  <Label x={x + CELL_W / 2} y={TAPE_Y - 8} size={9} weight={700} tone="probe">
                    {copy.snapshotMark}
                  </Label>
                ) : null}
              </g>
            );
          })}
          {frame.cutoff ? (
            <g>
              <line
                x1={cellX(frame.cutoff.version) + CELL_W + CELL_GAP / 2}
                x2={cellX(frame.cutoff.version) + CELL_W + CELL_GAP / 2}
                y1={TAPE_Y - 8}
                y2={TAPE_Y + CELL_H + 18}
                stroke={STATE.probe.strong}
                strokeWidth={1.4}
                strokeDasharray="3 2"
              />
              <Label
                x={cellX(frame.cutoff.version) + CELL_W + 6}
                y={TAPE_Y + CELL_H + 26}
                anchor="start"
                size={8.5}
                weight={600}
                tone="probe"
              >
                {frame.cutoff.at}
              </Label>
            </g>
          ) : null}
        </g>
      )}
      {frame.state ? (
        <g>
          {current !== null && frame.caption.kind !== "append" ? (
            <Lane
              points={[
                [
                  cellX(current) + CELL_W / 2,
                  TAPE_Y + CELL_H + (scene === "upcast" || scene === "temporal" ? 18 : 4),
                ],
                [STATE_BOX.x + STATE_BOX.w / 2, STATE_BOX.y - 2],
              ]}
              tone={frame.caption.kind === "v1-as-zero" ? "fail" : "on"}
              weight={1}
            />
          ) : null}
          <rect
            x={STATE_BOX.x}
            y={STATE_BOX.y}
            width={STATE_BOX.w}
            height={STATE_BOX.h}
            rx={7}
            fill={ROLE_FILL.service}
            stroke={INK}
          />
          <Label x={STATE_BOX.x + STATE_BOX.w / 2} y={STATE_BOX.y + 13} size={9} tone="on">
            {copy.state}
          </Label>
          <Label
            x={STATE_BOX.x + STATE_BOX.w / 2}
            y={STATE_BOX.y + 31}
            size={11.5}
            weight={700}
            mono
            tone="on"
          >
            {`${copy.balance(frame.state.balance)}, ${copy.version(frame.state.version)}`}
          </Label>
          {scene === "conflict" ? null : (
            <Label
              x={STATE_BOX.x + STATE_BOX.w + 14}
              y={STATE_BOX.y + STATE_BOX.h / 2}
              anchor="start"
              size={9.5}
              mono
            >
              {copy.read(frame.folded.length, frame.tape.length)}
            </Label>
          )}
        </g>
      ) : null}
      {caption && !ended ? (
        <Label x={10} y={222} anchor="start" size={10.5} weight={600} tone="on">
          {caption}
        </Label>
      ) : null}
      {ended && outcome !== "unexpected" ? (
        <Label
          x={WIDTH - 8}
          y={240}
          anchor="end"
          size={12}
          weight={700}
          tone={outcome === "lost-update" ? "fail" : "on"}
        >
          {copy.outcome[outcome]}
        </Label>
      ) : null}
    </Diagram>
  );
}

function Writers({
  frame,
  copy,
}: {
  readonly frame: Frame;
  readonly copy: (typeof COPY)[keyof typeof COPY];
}) {
  return (
    <g>
      {(["A", "B"] as const).map((name, i) => {
        const view = frame.writers.find((writer) => writer.name === name);
        const status = view?.status ?? "idle";
        const bad = status === "rejected";
        const y = 40 + i * 50;
        return (
          <g key={name} data-tone={bad ? "fail" : undefined}>
            <rect
              x={10}
              y={y}
              width={84}
              height={38}
              rx={6}
              fill={bad ? STATE.fail.soft : ROLE_FILL.client}
              stroke={bad ? STATE.fail.strong : INK}
              strokeWidth={status === "idle" ? 0.9 : 1.4}
            />
            <Label x={52} y={y + 12} size={9.5} weight={600} tone="on">
              {copy.writer(name)}
            </Label>
            <Label x={52} y={y + 27} size={8.5} mono tone={bad ? "fail" : "on"}>
              {view?.balance === null || view === undefined
                ? copy.status[status]
                : `${copy.status[status]} ${view.balance}`}
            </Label>
          </g>
        );
      })}
    </g>
  );
}
