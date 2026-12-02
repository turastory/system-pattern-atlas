import type { Locale } from "@/shared/i18n/locale";

/** Words on the retry storm stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "재시도 폭주 시뮬레이션",
    users: "사용자",
    service: (layer: number) => `서비스 ${layer}`,
    backend: "백엔드",
    capacity: (value: number) => `처리량 ${value}/s`,
    queue: (length: number, limit: number) => `대기열 ${length}/${limit}`,
    status: {
      incident: (seconds: string) => `장애 ${seconds}s`,
      watching: "회복 확인 중",
      stuck: (seconds: string) => `장애 끝난 지 ${seconds}s, 과부하 지속`,
      recovered: (seconds: string) => `${seconds}s 만에 회복`,
    },
    chartTitle: "백엔드 초당 시도와 사용자 실패, 최근 30초",
    story: {
      healthy: "정상",
      chart: "백엔드 초당 시도",
      wasted: (count: number) => `버려진 시도 ${count}`,
      perSecond: (value: number) => `${value}/s`,
    },
  },
  en: {
    title: "Retry storm simulation",
    users: "Users",
    service: (layer: number) => `Service ${layer}`,
    backend: "Backend",
    capacity: (value: number) => `capacity ${value}/s`,
    queue: (length: number, limit: number) => `queue ${length}/${limit}`,
    status: {
      incident: (seconds: string) => `outage ${seconds}s`,
      watching: "checking recovery",
      stuck: (seconds: string) => `${seconds}s after the outage, still overloaded`,
      recovered: (seconds: string) => `recovered in ${seconds}s`,
    },
    chartTitle: "Backend attempts per second and failed user requests, last 30 s",
    story: {
      healthy: "healthy",
      chart: "backend attempts per second",
      wasted: (count: number) => `wasted attempts ${count}`,
      perSecond: (value: number) => `${value}/s`,
    },
  },
} as const satisfies Record<Locale, unknown>;
