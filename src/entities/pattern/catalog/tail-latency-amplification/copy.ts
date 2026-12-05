import type { Locale } from "@/shared/i18n/locale";

/** Words on the tail latency scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "꼬리 지연 증폭 시뮬레이션",
    root: "루트",
    leaves: (n: number) => `리프 서버 ${n}대`,
    latency: "요청별 지연",
    predicted: (percent: number) => `1-(1-p)^n = ${percent}%`,
    slowCount: (slow: number, total: number) => `느린 요청 ${slow}/${total}`,
    waitingSlow: "느린 리프 하나를 기다리는 중",
    gathering: "응답 모으는 중",
    probation: (leaf: number) => `리프 ${leaf} 격리, 복제본이 응답`,
    hedging: "늦은 리프에 사본 전송",
    enough: (need: number) => `${need}대 응답 뒤 바로 답함`,
    outcome: (slow: number, total: number, p50: number) =>
      `느린 요청 ${slow}/${total}, p50 ${p50}ms`,
    run: {
      title: "팬아웃 실측: 리프 수에 따른 지연",
      header: "Go HTTP 리프, 요청 1,000건씩",
      share: "느린 요청 비율 (눈금: 식)",
      percentiles: "p50 / p99 ms",
      outcome: "리프 100대에서 p50도 100ms를 넘김",
    },
  },
  en: {
    title: "Tail latency amplification simulation",
    root: "Root",
    leaves: (n: number) => (n === 1 ? "1 leaf server" : `${n} leaf servers`),
    latency: "Latency per request",
    predicted: (percent: number) => `1-(1-p)^n = ${percent}%`,
    slowCount: (slow: number, total: number) => `slow ${slow}/${total}`,
    waitingSlow: "waiting on one slow leaf",
    gathering: "gathering answers",
    probation: (leaf: number) => `leaf ${leaf} on probation, replica answers`,
    hedging: "late leaves get a copy",
    enough: (need: number) => `answers once ${need} are back`,
    outcome: (slow: number, total: number, p50: number) => `slow ${slow}/${total}, p50 ${p50}ms`,
    run: {
      title: "Recorded fan-out run: latency by number of leaves",
      header: "Go HTTP leaves, 1,000 requests each",
      share: "slow request share (tick: formula)",
      percentiles: "p50 / p99 ms",
      outcome: "At 100 leaves even p50 passes 100 ms",
    },
  },
} as const satisfies Record<Locale, unknown>;
