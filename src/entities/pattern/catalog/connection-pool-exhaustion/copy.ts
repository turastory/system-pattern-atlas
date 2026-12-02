import type { Locale } from "@/shared/i18n/locale";

/** Words on the connection pool exhaustion stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "커넥션 풀 고갈 시뮬레이션",
    db: "PostgreSQL",
    orders: "/orders",
    reports: "/reports",
    query: (ms: string) => `쿼리 ${ms}`,
    ordersLatency: "/orders 응답",
    inUse: (used: number, size: number) => `${used}/${size}`,
    reportsPool: (used: number, size: number) => `reports ${used}/${size}`,
    status: {
      held: "/orders 쿼리 속도 유지",
      waiting: "/orders가 커넥션 대기 중",
      "timing-out": "connectionTimeout 초과로 실패",
    },
    chartTitle: "/orders 평균 응답 시간, 최근 30초",
    story: {
      at: (seconds: string) => `${seconds}초`,
      steady: "정상",
      running: (count: number) => `실행 ${count}`,
      failed: "/orders 실패",
      waiting: "커넥션 대기",
      reportsWaiting: "/reports 대기",
      cancelled: "문장 취소",
      leaks: "누수 경고",
    },
  },
  en: {
    title: "Connection pool exhaustion simulation",
    db: "PostgreSQL",
    orders: "/orders",
    reports: "/reports",
    query: (ms: string) => `query ${ms}`,
    ordersLatency: "/orders latency",
    inUse: (used: number, size: number) => `${used}/${size}`,
    reportsPool: (used: number, size: number) => `reports ${used}/${size}`,
    status: {
      held: "/orders at query speed",
      waiting: "/orders waiting for a connection",
      "timing-out": "failing past connectionTimeout",
    },
    chartTitle: "/orders mean latency, last 30 s",
    story: {
      at: (seconds: string) => `${seconds} s`,
      steady: "steady",
      running: (count: number) => `running ${count}`,
      failed: "/orders failed",
      waiting: "Waiting",
      reportsWaiting: "/reports waiting",
      cancelled: "Cancelled",
      leaks: "Leak warnings",
    },
  },
} as const satisfies Record<Locale, unknown>;
