import type { Locale } from "@/shared/i18n/locale";

/** Words on the connection-pooling scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "커넥션 풀링 실행 기록",
    header: {
      connect: "요청마다 연결을 열고 SELECT 1, 처음 40번",
      pool: "같은 요청, 처음 40ms",
      instances: "인스턴스 12개 × 풀 10, max_connections 100",
      little: "풀 max 5, 20ms 쿼리, acquireTimeoutMillis 200",
      bouncer: "클라이언트 200개, PostgreSQL max_connections 100",
    },
    legend: { connect: "연결 열기", query: "쿼리" },
    lanes: { connect: "요청마다 연결", pool: "풀 (max 10)" },
    p50: (connect: string, query: string) => `연결 p50 ${connect}, 쿼리 p50 ${query}`,
    whole: (count: number, ms: string) => `${count}번에 ${ms}`,
    opened: (opened: number, refused: number) => `열림 ${opened}, 거절 ${refused} (53300)`,
    inUse: "사용 중",
    waiting: "대기",
    rate: (rate: number) => `초당 ${rate}건`,
    little: (rate: number, hold: string, offered: string) => `${rate}/s × ${hold} = ${offered}`,
    timeouts: (count: number) => `시간 초과 ${count}`,
    meanInUse: (value: string) => `평균 사용 ${value}`,
    direct: "직접 연결",
    bouncer: "PgBouncer 거쳐",
    backends: (count: number) => `백엔드 ${count}`,
    clients: (connected: number, refused: number) =>
      refused > 0 ? `연결 ${connected}, 거절 ${refused}` : `연결 ${connected}`,
    unit: { s: "초", ms: "ms" },
  },
  en: {
    title: "Connection pooling runs",
    header: {
      connect: "A connection per request, SELECT 1, first 40",
      pool: "The same requests, first 40 ms",
      instances: "12 instances × pool of 10, max_connections 100",
      little: "Pool max 5, 20 ms queries, acquireTimeoutMillis 200",
      bouncer: "200 clients, PostgreSQL max_connections 100",
    },
    legend: { connect: "connect", query: "query" },
    lanes: { connect: "connection per request", pool: "pool (max 10)" },
    p50: (connect: string, query: string) => `connect p50 ${connect}, query p50 ${query}`,
    whole: (count: number, ms: string) => `${count} in ${ms}`,
    opened: (opened: number, refused: number) => `${opened} opened, ${refused} refused (53300)`,
    inUse: "in use",
    waiting: "waiting",
    rate: (rate: number) => `${rate} per second`,
    little: (rate: number, hold: string, offered: string) => `${rate}/s × ${hold} = ${offered}`,
    timeouts: (count: number) => `${count} timed out`,
    meanInUse: (value: string) => `mean in use ${value}`,
    direct: "direct",
    bouncer: "through PgBouncer",
    backends: (count: number) => `${count} backends`,
    clients: (connected: number, refused: number) =>
      refused > 0 ? `${connected} connected, ${refused} refused` : `${connected} connected`,
    unit: { s: " s", ms: " ms" },
  },
} as const satisfies Record<Locale, unknown>;
