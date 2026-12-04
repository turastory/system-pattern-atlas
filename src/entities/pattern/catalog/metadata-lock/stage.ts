import type { COPY } from "@/entities/pattern/catalog/metadata-lock/copy";
import {
  commitAt,
  outcomeOf,
  sessionsOf,
  stateAt,
  type Params,
  type SessionRun,
} from "@/entities/pattern/catalog/metadata-lock/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/**
 * A session's row up to run time `t`: holding a lock while idle is a thin line, work is a grey
 * bar, waiting for a lock is an amber bar.
 */
export function rowSpans(session: SessionRun, t: number): TimeSpan[] {
  return session.spans
    .filter((span) => span.from <= t)
    .map((span) => {
      const to = Math.min(t, span.to);
      if (span.activity === "holding") return { from: span.from, to, style: "thin" as const };
      if (span.activity === "waiting") return { from: span.from, to, tone: "block" as const };
      return { from: span.from, to };
    });
}

/** A's COMMIT as a dot; a DDL that gave up as a red cut. */
export function rowMarks(session: SessionRun, t: number): TimeMark[] {
  if (t < session.end) return [];
  if (session.result !== "ok") return [{ at: session.end, shape: "cut", tone: "fail" }];
  if (session.name === "A") return [{ at: session.end, shape: "dot" }];
  return [];
}

/** How long a session waited, once it is done (null while it runs or if it never waited). */
export function waitedMs(session: SessionRun): number | null {
  const waits = session.spans.filter((span) => span.activity === "waiting");
  if (waits.length === 0) return null;
  return Math.round(waits.reduce((sum, span) => sum + span.to - span.from, 0));
}

/** "2.7s" for whole runs of seconds, "17ms" below one second. */
export function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

/** Text after a finished row: how long it waited, or the error that ended the wait. */
export function rowEnd(session: SessionRun, t: number): { text: string; tone: Tone } | null {
  const state = stateAt(session, t);
  if (state === "failed") return { text: session.result, tone: "fail" };
  if (state !== "done" || session.name === "A") return null;
  const waited = waitedMs(session);
  if (waited === null)
    return { text: formatMs(session.end - (session.spans[0]?.from ?? 0)), tone: "on" };
  return { text: formatMs(waited), tone: "block" };
}

/** The tone of a session's lock tag: granted is ink, still pending amber, idle grey. */
export function lockTone(session: SessionRun, t: number): Tone {
  const state = stateAt(session, t);
  if (state === "idle" || state === "done" || state === "failed") return "idle";
  if (state === "waiting") return "block";
  return "on";
}

interface StoryEvent {
  readonly at: number;
  readonly text: string;
}

/** What happened in the run, in order, as caption lines. */
export function eventsOf(params: Params, copy: Copy): StoryEvent[] {
  const sessions = sessionsOf(params);
  const events: StoryEvent[] = [];
  for (const session of sessions) {
    const first = session.spans[0];
    if (!first) continue;
    if (session.name === "A") {
      events.push({ at: first.from, text: copy.events.read });
      events.push({ at: commitAt(params.scenario), text: copy.events.commit });
    } else if (session.name === "B") {
      const build = session.spans.find((span) => span.activity === "running");
      const wait = session.spans.find((span) => span.activity === "waiting");
      if (build) events.push({ at: build.from, text: copy.events.build });
      if (wait)
        events.push({ at: wait.from, text: build ? copy.events.endWait : copy.events.request });
      if (session.result !== "ok")
        events.push({ at: session.end, text: copy.events.timeout(session.result) });
    } else {
      const queued = first.activity === "waiting";
      events.push({
        at: first.from,
        text: queued ? copy.events.queued(session.name) : copy.events.ran(session.name),
      });
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

/** The caption at run time `t`: the latest event. */
export function captionAt(params: Params, t: number, copy: Copy): string {
  return (
    eventsOf(params, copy)
      .filter((event) => event.at <= t)
      .at(-1)?.text ?? ""
  );
}

/** The line once the run has ended. */
export function endText(params: Params, copy: Copy): string {
  const sessions = sessionsOf(params);
  const b = sessions.find((session) => session.name === "B");
  const outcome = outcomeOf(params.scenario);
  if (outcome === "gave-up") return copy.ends["gave-up"](b?.result ?? "");
  if (outcome === "end-wait") {
    const wait = b?.spans.find((span) => span.activity === "waiting");
    return copy.ends["end-wait"](wait ? Math.round(wait.to - wait.from) : 0);
  }
  const longest = Math.max(0, ...sessions.map((session) => waitedMs(session) ?? 0));
  return copy.ends.queued(longest);
}
