// Values copied from the recorded run in evidence/verify/tls-handshake/results.tsv and
// nginx-access.log (research/verify/tls-handshake/run.sh, 2026-12-07): nginx 1.30.8 with the
// page's nginx.conf, curl 8.23.0 and openssl s_client as clients, `tc qdisc netem delay 25ms` on
// each side (50 ms round trip). Medians of 10 connections; for resumed sessions and the kept-alive
// connection, of requests 2 to 11. verifiedRun.test.ts checks every value against those files.

export interface TimingRow {
  /** TCP connect() done (curl time_connect). */
  readonly connectMs: number;
  /** TLS handshake done (curl time_appconnect); 0 on a reused connection. */
  readonly appconnectMs: number;
  /** First byte of the response (curl time_starttransfer). */
  readonly firstByteMs: number;
}

export const TLS_RUN = {
  date: "2026-12-07",
  image: "nginx:stable-alpine",
  nginx: "1.30.8",
  serverOpenssl: "3.5.9",
  curl: "8.23.0",
  clientOpenssl: "3.5.10",
  rttMs: 50,
  rows: {
    "tls2-new": { connectMs: 51.7, appconnectMs: 158.3, firstByteMs: 210.9 },
    "tls3-new": { connectMs: 51.7, appconnectMs: 107.7, firstByteMs: 159.7 },
    "tls2-resumed": { connectMs: 51.5, appconnectMs: 104, firstByteMs: 156.1 },
    "tls3-resumed": { connectMs: 51.5, appconnectMs: 105.6, firstByteMs: 158.4 },
    keepalive: { connectMs: 0, appconnectMs: 0, firstByteMs: 53.3 },
  } satisfies Record<string, TimingRow>,
  /** openssl s_client sending a request as early data on one saved session. */
  early: {
    first: { status: 200, earlyData: "accepted" },
    replayed: { status: 200, earlyData: "accepted" },
    post: { status: 425, earlyData: "accepted" },
  },
} as const;

export type TimingId = keyof typeof TLS_RUN.rows;
