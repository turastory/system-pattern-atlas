import type { RowLabel } from "@/entities/pattern/catalog/leaky-bucket/story";
import type { Algorithm } from "@/entities/pattern/catalog/leaky-bucket/simulation";
import type { Locale } from "@/shared/i18n/locale";

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

/** Words on the leaky bucket scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "리키 버킷 시뮬레이션",
    client: "클라이언트",
    rows: {
      queue: "큐: 초당 5, 5건까지 대기",
      meter: "미터: 초당 5, burst 5",
      gcra: "GCRA: 초당 5, burst 5",
      token: "토큰 버킷: 초당 5, 토큰 6",
      delayed: "nginx burst=5",
      nodelay: "nginx burst=5 nodelay",
      delay2: "nginx burst=5 delay=2",
    } satisfies Record<RowLabel, string>,
    level: {
      queue: (v: number) => `대기 ${Math.round(v)}`,
      meter: (v: number) => `카운터 ${v.toFixed(1)}`,
      gcra: (v: number, intervalMs: number) => `TAT +${((v * intervalMs) / 1000).toFixed(1)}s`,
      token: (v: number) => `토큰 ${v.toFixed(1)}`,
      nginx: (v: number) => `excess ${v.toFixed(1)}`,
    } satisfies Record<Algorithm, (v: number, intervalMs: number) => string>,
    progress: (started: number, arrived: number) => `보냄 ${started}/${arrived}`,
    result: (allowed: number, sent: number, waitMs: number) =>
      `몰림 ${allowed}/${sent} 받음, 최대 대기 ${seconds(waitMs)}`,
    now: "지금",
    ago: "3초 전",
    sending: (rps: number) => `초당 ${rps}건 보냄`,
    burst: (count: number) => `한꺼번에 ${count}건`,
    idle: "쉬는 중",
    same: "모든 줄이 같은 요청을 받음",
    differ: "줄마다 받은 요청이 다름",
  },
  en: {
    title: "Leaky bucket simulation",
    client: "Client",
    rows: {
      queue: "queue: 5/s, up to 5 waiting",
      meter: "meter: 5/s, burst 5",
      gcra: "GCRA: 5/s, burst 5",
      token: "token bucket: 5/s, 6 tokens",
      delayed: "nginx burst=5",
      nodelay: "nginx burst=5 nodelay",
      delay2: "nginx burst=5 delay=2",
    } satisfies Record<RowLabel, string>,
    level: {
      queue: (v: number) => `waiting ${Math.round(v)}`,
      meter: (v: number) => `counter ${v.toFixed(1)}`,
      gcra: (v: number, intervalMs: number) => `TAT +${((v * intervalMs) / 1000).toFixed(1)}s`,
      token: (v: number) => `tokens ${v.toFixed(1)}`,
      nginx: (v: number) => `excess ${v.toFixed(1)}`,
    } satisfies Record<Algorithm, (v: number, intervalMs: number) => string>,
    progress: (started: number, arrived: number) => `sent ${started}/${arrived}`,
    result: (allowed: number, sent: number, waitMs: number) =>
      `burst: took ${allowed}/${sent}, longest wait ${seconds(waitMs)}`,
    now: "now",
    ago: "3 s ago",
    sending: (rps: number) => `sending ${rps}/s`,
    burst: (count: number) => `${count} at once`,
    idle: "idle",
    same: "every row took the same requests",
    differ: "rows took different requests",
  },
} as const satisfies Record<Locale, unknown>;
