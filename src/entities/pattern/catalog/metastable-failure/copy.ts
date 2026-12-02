import type { Locale } from "@/shared/i18n/locale";

/** Words on the metastable failure stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "준안정 장애 시뮬레이션",
    goodput: "goodput",
    dbLoad: "DB 도착/처리량",
    perSecond: (value: number) => `${value}/s`,
    steps: {
      retries: (value: number) => `재시도 ${value}/s`,
    },
    status: {
      vulnerable: "취약 상태, 정상 동작 중",
      trigger: (seconds: string) => `계기 ${seconds}s`,
      cut: (seconds: string) => `부하 줄임, ${seconds}s 남음`,
      stuck: (seconds: string) => `계기 끝난 지 ${seconds}s, 장애 지속`,
      recovered: "회복",
    },
    chartTitle: "초당 요청과 goodput, 최근 30초",
    legendArrivals: "DB 도착",
    legendGoodput: "goodput",
    story: {
      healthy: "정상",
      cache: (percent: number) => `캐시 ${percent}%`,
    },
  },
  en: {
    title: "Metastable failure simulation",
    goodput: "Goodput",
    dbLoad: "DB arrivals/capacity",
    perSecond: (value: number) => `${value}/s`,
    steps: {
      retries: (value: number) => `retries ${value}/s`,
    },
    status: {
      vulnerable: "vulnerable, running fine",
      trigger: (seconds: string) => `trigger ${seconds}s`,
      cut: (seconds: string) => `load cut, ${seconds}s left`,
      stuck: (seconds: string) => `${seconds}s after the trigger, still failing`,
      recovered: "recovered",
    },
    chartTitle: "Requests per second and goodput, last 30 s",
    legendArrivals: "DB arrivals",
    legendGoodput: "Goodput",
    story: {
      healthy: "healthy",
      cache: (percent: number) => `cache ${percent}%`,
    },
  },
} as const satisfies Record<Locale, unknown>;
