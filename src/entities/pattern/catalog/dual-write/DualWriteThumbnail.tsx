import { COPY } from "@/entities/pattern/catalog/dual-write/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/dual-write/simulation";
import {
  disagree,
  hopTones,
  packetsFor,
  WRITER_HOPS,
  type Hop,
} from "@/entities/pattern/catalog/dual-write/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its trace once. */
const TRACE = runScenario(THUMBNAIL_SCENARIO.params);

const W = 34;
const H = 26;
/** The detail stage's wide layout, scaled down: requests left, stores right, writes crossing. */
const LANES: Partial<Record<Hop, readonly Point[]>> = {
  "A-db": [
    [39, 26],
    [83, 26],
  ],
  "A-index": [
    [39, 36],
    [83, 76],
  ],
  "B-db": [
    [39, 76],
    [83, 36],
  ],
  "B-index": [
    [39, 86],
    [83, 86],
  ],
};

/**
 * The card loop: the same model and stage helpers as the detail simulation. Both requests
 * commit in order, A's index write lands after B's, and the index ends on the older price
 * (red) while the DB holds the newer one.
 */
export function DualWriteThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const { state } = stateAt(TRACE, time);
  const packets = packetsFor(TRACE, time);
  const tones = hopTones(packets);
  const stuck = time >= TRACE.endsAt && disagree(state);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {WRITER_HOPS.map((hop) => (
            <Lane key={hop} points={LANES[hop] ?? []} tone={tones[hop] ?? "idle"} weight={1} />
          ))}
          <Node
            x={22}
            y={31}
            w={W}
            h={H}
            radius={6}
            role="service"
            glyph="service"
            glyphScale={0.6}
          />
          <Node
            x={22}
            y={81}
            w={W}
            h={H}
            radius={6}
            role="service"
            glyph="service"
            glyphScale={0.6}
          />
          <Node
            x={100}
            y={31}
            w={W}
            h={H}
            radius={6}
            role="store"
            glyph="database"
            glyphScale={0.6}
          />
          <Node
            x={100}
            y={81}
            w={W}
            h={H}
            radius={6}
            role="cache"
            glyph="database"
            glyphScale={0.6}
            tone={stuck ? "fail" : undefined}
          />
          {packets.map((packet) => (
            <Packet
              key={packet.id}
              points={LANES[packet.hop] ?? []}
              t={packet.t}
              tone={packet.tone}
              r={2.6}
            />
          ))}
          <Label x={146} y={32} size={15} weight={650} tone="on" mono>
            {state.db.price}
          </Label>
          <Label x={146} y={82} size={15} weight={650} tone={stuck ? "fail" : "on"} mono>
            {state.index.price}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
