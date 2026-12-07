/**
 * Timing of TCP connection setup on Linux.
 *
 * - connect() returns once the SYN-ACK arrives: one round trip (RFC 9293, Section 3.5).
 * - A dropped SYN is resent after the retransmission timeout, which starts at 1 s
 *   (RFC 6298, Section 2.1). Since Linux 6.5 it stays 1 s for tcp_syn_linear_timeouts
 *   retransmissions and the first backoff (2^0), then doubles, and gives up after
 *   tcp_syn_retries + tcp_syn_linear_timeouts of them
 *   (https://docs.kernel.org/networking/ip-sysctl.html, net/ipv4/tcp_timer.c).
 * - The side that closes first keeps the connection in TIME-WAIT; Linux holds it 60 s
 *   (TCP_TIMEWAIT_LEN in include/net/tcp.h).
 */

export interface SynRetryConfig {
  /** net.ipv4.tcp_syn_retries */
  readonly synRetries: number;
  /** net.ipv4.tcp_syn_linear_timeouts */
  readonly linearTimeouts: number;
  /** Initial retransmission timeout (TCP_TIMEOUT_INIT). */
  readonly initialRtoMs: number;
}

/** Linux defaults: 6 retries, 4 linear timeouts, 1 s initial RTO. */
export const LINUX_SYN_DEFAULTS: SynRetryConfig = {
  synRetries: 6,
  linearTimeouts: 4,
  initialRtoMs: 1000,
};

export interface SynSchedule {
  /** When the SYN is sent, then each retransmission, in ms after connect() was called. */
  readonly sends: readonly number[];
  /** When connect() fails with ETIMEDOUT if no SYN-ACK came. */
  readonly giveUpAtMs: number;
}

/** The SYN send times of one connect() whose SYNs all go unanswered. */
export function synSchedule(config: SynRetryConfig = LINUX_SYN_DEFAULTS): SynSchedule {
  const sends = [0];
  let at = 0;
  let rto = config.initialRtoMs;
  const retransmits = config.synRetries + config.linearTimeouts;
  for (let count = 1; count <= retransmits; count += 1) {
    at += rto;
    sends.push(at);
    if (count > config.linearTimeouts) rto *= 2;
  }
  return { sends, giveUpAtMs: at + rto };
}

/**
 * How long connect() takes when the server drops every SYN that reaches it before
 * `dropUntilMs` (counted from the same start), e.g. while its accept queue is full.
 * Null when connect() gives up first.
 */
export function connectTimeMs(
  rttMs: number,
  dropUntilMs = 0,
  config: SynRetryConfig = LINUX_SYN_DEFAULTS,
): number | null {
  const { sends, giveUpAtMs } = synSchedule(config);
  const answered = sends.find((at) => at + rttMs / 2 >= dropUntilMs);
  if (answered === undefined) return null;
  const done = answered + rttMs;
  return done <= giveUpAtMs ? done : null;
}

/**
 * Time to the response of one small request: the handshake round trip, then the request's.
 * On a connection kept open from an earlier request only the request's round trip is left.
 */
export function requestTimeMs(rttMs: number, reuseConnection: boolean): number {
  return reuseConnection ? rttMs : 2 * rttMs;
}

/** Linux TCP_TIMEWAIT_LEN. */
export const TIME_WAIT_MS = 60_000;

/**
 * Sockets in TIME-WAIT on the side that closes first, at a steady rate of new connections:
 * every connection closed in the last 60 s.
 */
export function timeWaitSockets(connectionsPerSecond: number, timeWaitMs = TIME_WAIT_MS): number {
  return Math.round((connectionsPerSecond * timeWaitMs) / 1000);
}
