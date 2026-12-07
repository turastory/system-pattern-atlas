/**
 * The reverse-proxy entry as recorded runs (research/verify/reverse-proxy, copied to
 * recordedRuns.ts). Local runs on one machine, not production traffic: nginx 1.30.8
 * (nginx.conf on this page) in front of two Go backends, app-a and app-b, with a Go client, all
 * in Docker on one network. Each backend answers with what it saw (Host, X-Forwarded-For,
 * X-Forwarded-Proto, Forwarded, its TCP peer and the client address the page's ClientIP trusts)
 * and logs when each request started and ended.
 * - route: 12 HTTPS requests for shop.example and img.example paths.
 * - client-ip: GET /whoami without and with a forged X-Forwarded-For.
 * - buffer: an 8 MiB response read slowly, with proxy_buffering on and off.
 * - timeout: GET /slow (app-a takes 3 s) with proxy_read_timeout 1s.
 * - retry: one GET, one POST and one POST with non_idempotent to an upstream of app-a (slow)
 *   and app-b (fast), proxy_read_timeout 1s.
 *
 * Thumbnail scenario (the route run): twelve requests reach the proxy one after another, and
 * each goes on to app-a or app-b by its host and path.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/reverse-proxy/recordedRuns";

export type SceneId = "route" | "client-ip" | "buffer" | "timeout" | "retry";

export const RUN = {
  route: "rp/route",
  clientIp: "rp/client-ip",
  bufferOn: "rp/buffer-on",
  bufferOff: "rp/buffer-off",
  timeout: "rp/timeout",
  retryGet: "rp/retry-get",
  retryPost: "rp/retry-post",
  retryUnsafe: "rp/retry-unsafe",
} as const;

export type RunId = (typeof RUN)[keyof typeof RUN];

export function runRows(run: RunId): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

export function fields(note: string): Readonly<Record<string, string>> {
  return Object.fromEntries(
    note
      .split(" ")
      .filter((part) => part.includes("="))
      .map((part) => {
        const at = part.indexOf("=");
        return [part.slice(0, at), part.slice(at + 1)];
      }),
  );
}

/** The addresses of the client, the proxy, app-a and app-b on the run's network. */
export const ADDRESSES = (() => {
  const row = RECORDED.rows.find((item) => item.metric === "addresses")!;
  const [client, proxy, a, b] = row.value.split(",");
  return { client: client!, proxy: proxy!, a: a!, b: b! };
})();

export type Backend = "a" | "b";

/* ---------- Route ---------- */

export interface RoutedRequest {
  readonly host: string;
  readonly path: string;
  readonly backend: Backend;
  /** X-Forwarded-Proto as the backend received it. */
  readonly proto: string;
  readonly status: number;
}

export const ROUTED: readonly RoutedRequest[] = runRows(RUN.route)
  .filter((row) => row.node === "client")
  .toSorted((a, b) => a.tMs - b.tMs)
  .map((row) => {
    const note = fields(row.note);
    return {
      host: note.host!,
      path: note.path!,
      backend: note.backend as Backend,
      proto: note.proto!,
      status: Number(note.status),
    };
  });

/* ---------- Client address ---------- */

export interface AddressReading {
  /** X-Forwarded-For the client itself sent, "-" for none. */
  readonly sent: string;
  /** X-Forwarded-For as the backend received it. */
  readonly received: string;
  /** The backend's TCP peer. */
  readonly peer: string;
  /** The leftmost X-Forwarded-For entry. */
  readonly leftmost: string;
  /** reverseproxy.ClientIP with one trusted proxy. */
  readonly trusted: string;
  readonly forwarded: string;
}

export const ADDRESS_READINGS: readonly AddressReading[] = runRows(RUN.clientIp)
  .filter((row) => row.node === "client")
  .toSorted((a, b) => a.tMs - b.tMs)
  .map((row) => {
    const note = fields(row.note);
    return {
      sent: note.sent_xff!,
      received: note.xff!,
      peer: note.peer!,
      leftmost: note.xff!.split(",")[0]!,
      trusted: note.client!,
      forwarded: row.note.slice(row.note.indexOf("fwd=") + 4).split(" ")[0]!,
    };
  });

/* ---------- Spans: who was busy when ---------- */

export interface Span {
  readonly start: number;
  readonly end: number;
}

/** The client's request: when it was sent, how long until the answer, and the answer. */
export interface ClientCall extends Span {
  readonly status: number;
  /** The backend that answered, when the body said so. */
  readonly backend?: Backend;
}

export function clientCall(run: RunId): ClientCall {
  const row = runRows(run).find((item) => item.node === "client")!;
  const note = fields(row.note);
  return {
    start: row.tMs,
    end: row.tMs + Number(row.value),
    status: Number(note.status),
    backend: note.backend as Backend | undefined,
  };
}

/** How long each backend worked on the run's requests, from its start and end log lines. */
export function backendSpans(run: RunId, backend: Backend): readonly Span[] {
  const rows = runRows(run).filter((row) => row.node === `app-${backend}`);
  const starts = rows.filter((row) => row.metric === "start");
  const ends = rows.filter((row) => row.metric === "end");
  return starts.map((start, index) => ({ start: start.tMs, end: ends[index]!.tMs }));
}

/** Requests a run made the backends execute. */
export function executions(run: RunId): number {
  return backendSpans(run, "a").length + backendSpans(run, "b").length;
}

export function spanMs(span: Span): number {
  return span.end - span.start;
}

/* ---------- Timing ---------- */

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

/** Share (0 to 1) of the run shown at `elapsed`. */
export function progressAt(elapsed: number, playMs: number = SCENE_TIMING.playMs): number {
  return Math.min(1, elapsed / playMs);
}

export const THUMBNAIL_SCENARIO = {
  playMs: 4_800,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every request delivered. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
