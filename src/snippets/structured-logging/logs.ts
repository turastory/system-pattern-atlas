/**
 * Reading structured logs: one JSON object per line, filtered by field instead of by text.
 *
 * The recorded structured-logging runs on this page were summarized with these functions: who saw
 * a 5xx on a route since a time, how a result compares with the truth, and how a gateway's lines
 * join an orders service's lines by request_id or, without it, by overlapping time.
 */

export type LogLine = Readonly<Record<string, unknown>>;

/** Parses JSON lines. A line that isn't a JSON object is counted, not guessed at. */
export function parseJsonLines(text: string): { lines: LogLine[]; invalid: number } {
  const lines: LogLine[] = [];
  let invalid = 0;
  for (const raw of text.split("\n")) {
    if (raw.trim() === "") continue;
    try {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === "object" && !Array.isArray(value)) lines.push(value as LogLine);
      else invalid += 1;
    } catch {
      invalid += 1;
    }
  }
  return { lines, invalid };
}

export interface Question {
  readonly route: string;
  readonly minStatus: number;
  /** RFC 3339 time in UTC; lines at or after it count. */
  readonly since: string;
  /** Key names; the defaults are the ones snippets/structured-logging Middleware writes. */
  readonly keys?: { readonly user?: string; readonly route?: string; readonly status?: string };
}

/** Users with a line on `route` with a status of at least `minStatus` since `since`, sorted. */
export function usersMatching(lines: readonly LogLine[], q: Question): string[] {
  const userKey = q.keys?.user ?? "user_id";
  const routeKey = q.keys?.route ?? "route";
  const statusKey = q.keys?.status ?? "status";
  const since = Date.parse(q.since);
  const users = new Set<string>();
  for (const line of lines) {
    const status = line[statusKey];
    const user = line[userKey];
    if (
      line[routeKey] === q.route &&
      typeof status === "number" &&
      status >= q.minStatus &&
      typeof line.time === "string" &&
      Date.parse(line.time) >= since &&
      typeof user === "string"
    )
      users.add(user);
  }
  return [...users].sort();
}

/** What a query found against the true answer: users it missed and users it named wrongly. */
export function compareToTruth(found: readonly string[], truth: readonly string[]) {
  const want = new Set(truth);
  const got = new Set(found);
  return {
    found: got.size,
    misses: truth.filter((user) => !got.has(user)),
    falseMatches: [...got].filter((user) => !want.has(user)).sort(),
  };
}

/** Each front line with the back lines that carry its request_id. */
export function joinByRequestId(front: readonly LogLine[], back: readonly LogLine[]) {
  const byId: Record<string, LogLine[]> = {};
  for (const line of back) {
    const id = line.request_id;
    if (typeof id === "string") (byId[id] ??= []).push(line);
  }
  return front.map((line) => ({
    front: line,
    back: typeof line.request_id === "string" ? (byId[line.request_id] ?? []) : [],
  }));
}

/** [start, end] in ms of a line written at the end of a request lasting duration_ms. */
export function interval(line: LogLine): readonly [number, number] {
  const end = Date.parse(String(line.time));
  const ms = typeof line.duration_ms === "number" ? line.duration_ms : 0;
  return [end - ms, end];
}

/**
 * Without a shared ID, the back lines that could belong to each front line: those whose
 * request overlaps it in time. One candidate is a match; more is a guess.
 */
export function candidatesByTime(front: readonly LogLine[], back: readonly LogLine[]): number[] {
  const spans = back.map(interval);
  return front.map((line) => {
    const [start, end] = interval(line);
    return spans.filter(([s, e]) => s <= end && e >= start).length;
  });
}

/** Lines that don't have `key`, such as a code path that names its fields differently. */
export function missingKey(lines: readonly LogLine[], key: string): number {
  return lines.filter((line) => !(key in line)).length;
}
