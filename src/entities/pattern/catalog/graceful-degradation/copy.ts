import type { Locale } from "@/shared/i18n/locale";

/** Words on the graceful degradation stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "단계적 기능 축소 시뮬레이션",
    answer: "응답",
    ms: (value: number | null) => (value === null ? "-" : `${value}ms`),
    failed: (part: string) => `${part} 실패`,
    openCalls: (count: number) => `열린 호출 ${count}`,
    killed: "호출 안 함",
    blocks: {
      cached: "캐시",
      stale: (age: string) => (age ? `${age} 전 사본` : "오래된 사본"),
      omitted: "빠짐",
    },
    story: {
      page: "페이지",
      spec: (essential: boolean, timeoutMs: number) =>
        `${essential ? "필수" : "부가"}, ${timeoutMs}ms`,
      allHealthy: "모두 정상",
      fault: (part: string, kind: "slow" | "error") =>
        `${part} ${kind === "slow" ? "느림" : "오류"}`,
      killOn: "킬 스위치 켬",
      outcome: (full: number, degraded: number, failed: number) =>
        `전체 ${full}, 축소 ${degraded}, 실패 ${failed}`,
    },
  },
  en: {
    title: "Graceful degradation simulation",
    answer: "answer",
    ms: (value: number | null) => (value === null ? "-" : `${value}ms`),
    failed: (part: string) => `${part} failed`,
    openCalls: (count: number) => `open calls ${count}`,
    killed: "not called",
    blocks: {
      cached: "cache",
      stale: (age: string) => (age ? `copy ${age} old` : "stale copy"),
      omitted: "left out",
    },
    story: {
      page: "Page",
      spec: (essential: boolean, timeoutMs: number) =>
        `${essential ? "essential" : "optional"}, ${timeoutMs}ms`,
      allHealthy: "all healthy",
      fault: (part: string, kind: "slow" | "error") => `${part} ${kind}`,
      killOn: "kill switch on",
      outcome: (full: number, degraded: number, failed: number) =>
        `full ${full}, degraded ${degraded}, failed ${failed}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
