import type { Locale } from "@/shared/i18n/locale";

/** Words on the exponential backoff stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "지수 백오프 시뮬레이션",
    clients: (count: number) => `클라이언트 ${count}`,
    service: "서비스",
    status: { down: "서비스 장애, 모든 시도 실패" },
    story: {
      rate: (count: number) => `시도 ${count}/s`,
      stillWaiting: (count: number) => `복구됐지만 ${count}개가 아직 대기`,
      outcome: (attempts: number, failed: number) =>
        `장애 중 시도 ${attempts}, 실패한 호출 ${failed}`,
      recoveryWait: (ms: string) => `복구 뒤 가장 긴 대기 ${ms}`,
      noCap: "상한 없음",
    },
  },
  en: {
    title: "Exponential backoff simulation",
    clients: (count: number) => `${count} clients`,
    service: "Service",
    status: { down: "service down, every attempt fails" },
    story: {
      rate: (count: number) => `${count} attempts/s`,
      stillWaiting: (count: number) => `recovered, ${count} still waiting`,
      outcome: (attempts: number, failed: number) =>
        `attempts while down ${attempts}, calls failed ${failed}`,
      recoveryWait: (ms: string) => `longest wait after recovery ${ms}`,
      noCap: "no cap",
    },
  },
} as const satisfies Record<Locale, unknown>;
