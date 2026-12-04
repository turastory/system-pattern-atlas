import type { COPY } from "@/entities/pattern/catalog/online-ddl/copy";
import {
  outcomeOf,
  ptOscUpdates,
  rowsOf,
  timingsOf,
  type Params,
  type Row,
} from "@/entities/pattern/catalog/online-ddl/simulation";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/** A row up to run time `t`: setup is a thin line, work a grey bar, a lock wait amber. */
export function rowSpans(row: Row, t: number): TimeSpan[] {
  return row.spans
    .filter((span) => span.from <= t)
    .map((span) => {
      const to = Math.min(t, span.to);
      if (span.activity === "setup") return { from: span.from, to, style: "thin" as const };
      if (span.activity === "stream") return { from: span.from, to, style: "dashed" as const };
      if (span.activity === "waiting") return { from: span.from, to, tone: "block" as const };
      return { from: span.from, to };
    });
}

/** The table swap of pt-online-schema-change, once reached. */
export function rowMarks(row: Row, t: number): TimeMark[] {
  return row.swapAt !== null && t >= row.swapAt ? [{ at: row.swapAt, shape: "dot" }] : [];
}

export function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

interface StoryEvent {
  readonly at: number;
  readonly text: string;
}

export function eventsOf(params: Params, copy: Copy): StoryEvent[] {
  const [ddl, dml] = rowsOf(params);
  if (params.scenario === "pt-osc-add-column") {
    const copyFrom = ddl.spans[1]?.from ?? 0;
    return [
      { at: 0, text: copy.events.ddl },
      { at: copyFrom, text: copy.events.triggers },
      { at: ddl.swapAt ?? 0, text: copy.events.swap },
    ];
  }
  const update = dml.spans[0];
  const events: StoryEvent[] = [{ at: ddl.spans[0]?.from ?? 0, text: copy.events.ddl }];
  if (update) {
    events.push({ at: update.from, text: copy.events.update });
    if (update.activity === "waiting")
      events.push({ at: update.from + 100, text: copy.events.waiting });
    else events.push({ at: update.to, text: copy.events.ran });
  }
  return events.sort((a, b) => a.at - b.at);
}

export function captionAt(params: Params, t: number, copy: Copy): string {
  return (
    eventsOf(params, copy)
      .filter((event) => event.at <= t)
      .at(-1)?.text ?? ""
  );
}

export function endText(params: Params, copy: Copy): string {
  const { ddlMs, updateMs } = timingsOf(params);
  if (params.scenario === "pt-osc-add-column")
    return copy.ends.ptosc(ptOscUpdates().count, formatMs(updateMs));
  const outcome = outcomeOf(params);
  return copy.ends[outcome](formatMs(ddlMs), formatMs(updateMs));
}

/** The UPDATE's time once it is done, or null while it runs. */
export function updateDoneMs(params: Params, t: number): number | null {
  const [, dml] = rowsOf(params);
  if (params.scenario === "pt-osc-add-column") return null;
  return t >= dml.end ? timingsOf(params).updateMs : null;
}
