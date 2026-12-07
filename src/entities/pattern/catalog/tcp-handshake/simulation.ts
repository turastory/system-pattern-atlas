import type { Tone } from "@/shared/sim/palette";
import {
  requestTimeMs,
  synSchedule,
  TIME_WAIT_MS,
  type SynRetryConfig,
} from "@/snippets/tcp-handshake/handshake";

/*
 * Fixed message timelines for the TCP handshake scenes and thumbnail. Times are ms of model
 * time; a message crosses the network in half a round trip. The timing rules come from the
 * page's TypeScript example (snippets/tcp-handshake/handshake.ts).
 */

export type Side = "client" | "server";

/** One segment or request on the sequence diagram. */
export interface Message {
  readonly id: string;
  readonly from: Side;
  readonly sendAt: number;
  readonly arriveAt: number;
  /** What the segment carries, written beside its sender. */
  readonly lines: readonly string[];
  /** Handshake segments are drawn blue; requests and responses in ink. */
  readonly kind: "handshake" | "data";
  /** The receiver drops it. */
  readonly dropped?: boolean;
  /** Overrides the colour of `kind`, e.g. grey for the TCP segments under a TLS handshake. */
  readonly tone?: Tone;
}

export interface SequenceRun {
  readonly rttMs: number;
  readonly messages: readonly Message[];
  readonly endsAt: number;
}

function message(
  id: string,
  from: Side,
  sendAt: number,
  rttMs: number,
  lines: readonly string[],
  kind: Message["kind"],
): Message {
  return { id, from, sendAt, arriveAt: sendAt + rttMs / 2, lines, kind };
}

/**
 * One request on a new connection: SYN, SYN-ACK, then the ACK with the request right behind
 * it (RFC 9293 Figure 6, lines 4 and 5), and the response.
 */
export function handshakeRun(rttMs: number): SequenceRun {
  const half = rttMs / 2;
  const messages = [
    message("syn", "client", 0, rttMs, ["SYN"], "handshake"),
    message("synack", "server", half, rttMs, ["SYN-ACK"], "handshake"),
    message("ack", "client", rttMs, rttMs, ["ACK", "GET /"], "data"),
    message("response", "server", rttMs + half, rttMs, ["200 OK"], "data"),
  ];
  return { rttMs, messages, endsAt: requestTimeMs(rttMs, false) };
}

/** When connect() returns in `handshakeRun`: the SYN-ACK has arrived. */
export function connectReturnsAt(run: SequenceRun): number {
  return run.messages.find((item) => item.id === "synack")?.arriveAt ?? 0;
}

/**
 * `count` small requests one after another: on a new connection each (handshake first) or on
 * one connection opened by the first request and kept open.
 */
export function requestsRun(rttMs: number, count: number, reuse: boolean): SequenceRun {
  const half = rttMs / 2;
  const messages: Message[] = [];
  let at = 0;
  for (let index = 0; index < count; index += 1) {
    const handshake = index === 0 || !reuse;
    if (handshake) {
      messages.push(message(`syn${index}`, "client", at, rttMs, ["SYN"], "handshake"));
      messages.push(
        message(`synack${index}`, "server", at + half, rttMs, ["SYN-ACK"], "handshake"),
      );
      at += rttMs;
    }
    messages.push(message(`get${index}`, "client", at, rttMs, ["GET"], "data"));
    messages.push(message(`ok${index}`, "server", at + half, rttMs, ["200"], "data"));
    at += rttMs;
  }
  return { rttMs, messages, endsAt: at };
}

/** When each request of a `requestsRun` got its response. */
export function responseTimes(run: SequenceRun): number[] {
  return run.messages.filter((item) => item.id.startsWith("ok")).map((item) => item.arriveAt);
}

/**
 * Client sockets in TIME-WAIT at `atMs` after closing one connection every `everyMs` from 0,
 * `count` in all, each kept `timeWaitMs` (Linux: 60 s).
 */
export function timeWaitAt(
  atMs: number,
  count: number,
  everyMs: number,
  timeWaitMs = TIME_WAIT_MS,
): number {
  let open = 0;
  for (let index = 0; index < count; index += 1) {
    const closedAt = index * everyMs;
    if (closedAt <= atMs && atMs < closedAt + timeWaitMs) open += 1;
  }
  return open;
}

/** The SYN sends of one connect() that starts at `startMs`, in the scene's absolute time. */
export function synSends(startMs: number, config?: SynRetryConfig): number[] {
  return synSchedule(config).sends.map((at) => startMs + at);
}

/** The scene timeline: a 50 ms round trip, as in the recorded run. */
export const RTT_MS = 50;

/** The thumbnail replays the handshake run. */
export const THUMBNAIL_SCENARIO = {
  run: handshakeRun(RTT_MS),
  /** Model ms per real ms: 100 ms of model time over 2.4 s. */
  slowdown: 24,
  holdMs: 1600,
} as const;
