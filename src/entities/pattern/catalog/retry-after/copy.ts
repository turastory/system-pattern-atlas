import type { Locale } from "@/shared/i18n/locale";

/** Words on the Retry-After scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "Retry-After 시뮬레이션",
    rows: {
      none: "헤더 없음, 지수 백오프",
      same: "Retry-After 따름",
    },
    short: { none: "백오프", same: "Retry-After" },
    runs: {
      same: "모두 같은 Retry-After",
      jitter: "클라이언트가 [값, 1.5배) 지터",
      spread: "서버가 초마다 5개씩 배정",
    },
    blocked: { 429: "한도 초과, 3s에 초기화", 503: "장애, 3s부터 초당 5건" },
    rejected: (status: number, n: number) => `${status} ${n}번`,
    ok: (at: string) => `200 ${at}`,
    runTally: (status: number, rejected: number, through: number, total: number) =>
      `${status} ${rejected}건, 통과 ${through}/${total}`,
    lastOk: (at: string) => `마지막 200 ${at}`,
  },
  en: {
    title: "Retry-After simulation",
    rows: {
      none: "No header, exponential back-off",
      same: "Follows Retry-After",
    },
    short: { none: "back-off", same: "Retry-After" },
    runs: {
      same: "Same Retry-After for all",
      jitter: "Client jitter in [value, 1.5x)",
      spread: "Server books 5 per second",
    },
    blocked: { 429: "over the limit, resets at 3s", 503: "outage, then 5/s from 3s" },
    rejected: (status: number, n: number) => `${status} x${n}`,
    ok: (at: string) => `200 at ${at}`,
    runTally: (status: number, rejected: number, through: number, total: number) =>
      `${status} x${rejected}, through ${through}/${total}`,
    lastOk: (at: string) => `last 200 at ${at}`,
  },
} as const satisfies Record<Locale, unknown>;
