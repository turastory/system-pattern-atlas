import type { Locale } from "@/shared/i18n/locale";

/** Words on the circuit breaker stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "서킷 브레이커 시뮬레이션",
    client: "클라이언트",
    breaker: "브레이커",
    service: "서비스",
    notRecording: "기록 중지",
    healthy: "정상",
    failing: (percent: number) => `실패 ${percent}%`,
    chartTitle: "초당 호출, 최근 30초",
    story: {
      noBreaker: "브레이커 없음",
      allThrough: "모든 호출이 서비스까지 감",
      closed: "CLOSED, 실패율 집계",
      open: (seconds: string) => `OPEN, 즉시 실패, 대기 ${seconds}s`,
      halfOpen: (sent: number, total: number) => `HALF_OPEN, 시험 ${sent}/${total}`,
      rate: (rate: number, threshold: number) =>
        rate < 0
          ? `집계 중, 기준 ${threshold}%`
          : `실패율 ${Math.round(rate)}%, 기준 ${threshold}%`,
      calls: "호출",
      outcome: (reached: number, failed: number, rejected: number, opened: number) =>
        `도달 ${reached}, 실패 ${failed}, 거절 ${rejected}, 열림 ${opened}`,
    },
  },
  en: {
    title: "Circuit breaker simulation",
    client: "Client",
    breaker: "Breaker",
    service: "Service",
    notRecording: "not recording",
    healthy: "healthy",
    failing: (percent: number) => `${percent}% failing`,
    chartTitle: "Calls per second, last 30 s",
    story: {
      noBreaker: "no breaker",
      allThrough: "every call reaches the service",
      closed: "CLOSED, counting failures",
      open: (seconds: string) => `OPEN, failing fast, wait ${seconds}s`,
      halfOpen: (sent: number, total: number) => `HALF_OPEN, trial ${sent}/${total}`,
      rate: (rate: number, threshold: number) =>
        rate < 0
          ? `collecting, threshold ${threshold}%`
          : `${Math.round(rate)}% failed, threshold ${threshold}%`,
      calls: "calls",
      outcome: (reached: number, failed: number, rejected: number, opened: number) =>
        `reached ${reached}, failed ${failed}, rejected ${rejected}, opened ${opened}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
