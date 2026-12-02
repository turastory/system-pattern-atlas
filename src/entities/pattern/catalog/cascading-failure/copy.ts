import type { Locale } from "@/shared/i18n/locale";

/** Words on the cascading failure stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "연쇄 장애 시뮬레이션",
    balancer: "Envoy",
    threads: "스레드",
    status: {
      contained: "서버 1대 다운, 버티는 중",
      spreading: "번지는 중",
      collapsed: "전체 장애",
      stuck: "서버 복귀 후에도 장애",
      recovered: "회복",
    },
    story: {
      steady: "정상",
      at: (seconds: string) => `${seconds}초`,
      crashes: (count: number) => `크래시 ${count}`,
      queue: "대기열",
    },
  },
  en: {
    title: "Cascading failure simulation",
    balancer: "Envoy",
    threads: "Threads",
    status: {
      contained: "one server down, holding",
      spreading: "spreading",
      collapsed: "total outage",
      stuck: "still failing after restart",
      recovered: "recovered",
    },
    story: {
      steady: "steady",
      at: (seconds: string) => `${seconds} s`,
      crashes: (count: number) => `crashes ${count}`,
      queue: "queue",
    },
  },
} as const satisfies Record<Locale, unknown>;
