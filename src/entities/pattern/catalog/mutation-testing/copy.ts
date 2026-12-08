import type { Locale } from "@/shared/i18n/locale";

/** Words on the mutation-testing scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "cart.ts에 StrykerJS를 돌린 기록 (만든 예)",
    thumbTitle:
      "두 테스트 모두 모든 줄을 실행하지만, 약한 테스트는 뮤턴트 9개를 살리고 보강한 테스트는 1개만 살리는 모습",
    file: "cart.ts",
    covered: "실행됨",
    mutants: "뮤턴트",
    coverageSummary: (lines: number, branches: number) =>
      `줄 커버리지 ${lines}%, 분기 ${branches}%`,
    legendKilled: "죽음",
    legendSurvived: "생존",
    runSummary: (killed: number, survived: number, score: number) =>
      `죽음 ${killed}, 생존 ${survived}, 점수 ${score}%`,
    breakLine: (threshold: number, exit: number) =>
      `thresholds.break ${threshold}: ${exit === 0 ? "통과" : "실패"} (exit ${exit})`,
    original: "원래 코드",
    mutant: "뮤턴트",
    qty: "qty",
    skip: "건너뜀",
    addZero: "0원 더함",
    add: (amount: string) => `${amount}원 더함`,
    same: "합계 같음",
    differs: "합계 다름",
    ignoredSummary: (killed: number, ignored: number, score: number) =>
      `disable 주석 뒤: 죽음 ${killed}, ignored ${ignored}, 점수 ${score}%`,
    costRows: {
      vitest: "vitest 한 번",
      stryker: "Stryker 전체",
      incremental: "Stryker 증분",
    },
    seconds: (ms: number) => `${(ms / 1000).toFixed(1)}초`,
    costSummary: (mutants: number, perMutant: number, reused: number) =>
      `뮤턴트 ${mutants}개, 뮤턴트당 테스트 ${perMutant}개, 증분 재사용 ${reused}개`,
  },
  en: {
    title: "StrykerJS on cart.ts, as recorded (constructed example)",
    thumbTitle:
      "Both suites run every line, but the weak one lets 9 mutants survive and the strengthened one only 1",
    file: "cart.ts",
    covered: "executed",
    mutants: "mutants",
    coverageSummary: (lines: number, branches: number) =>
      `line coverage ${lines}%, branches ${branches}%`,
    legendKilled: "killed",
    legendSurvived: "survived",
    runSummary: (killed: number, survived: number, score: number) =>
      `killed ${killed}, survived ${survived}, score ${score}%`,
    breakLine: (threshold: number, exit: number) =>
      `thresholds.break ${threshold}: ${exit === 0 ? "pass" : "fail"} (exit ${exit})`,
    original: "original",
    mutant: "mutant",
    qty: "qty",
    skip: "skipped",
    addZero: "adds 0",
    add: (amount: string) => `adds ${amount}`,
    same: "same sum",
    differs: "sum differs",
    ignoredSummary: (killed: number, ignored: number, score: number) =>
      `with the disable comment: killed ${killed}, ignored ${ignored}, score ${score}%`,
    costRows: {
      vitest: "one vitest run",
      stryker: "full Stryker run",
      incremental: "incremental Stryker",
    },
    seconds: (ms: number) => `${(ms / 1000).toFixed(1)} s`,
    costSummary: (mutants: number, perMutant: number, reused: number) =>
      `${mutants} mutants, ${perMutant} tests per mutant, ${reused} reused`,
  },
} as const satisfies Record<Locale, unknown>;
