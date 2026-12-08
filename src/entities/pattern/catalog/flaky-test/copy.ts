import type { Locale } from "@/shared/i18n/locale";

/** Words on the flaky-test scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "같은 코드로 테스트를 200번 돌린 기록 (만든 예)",
    thumbTitle:
      "같은 코드로 200번 돌린 테스트 줄마다 실패한 실행이 빨갛게 섞이다가, 원인을 고친 뒤 모두 통과하는 모습",
    runsOf: (runs: number) => `실행 ${runs}번`,
    failed: (failed: number, runs: number) => `${failed}/${runs}`,
    rows: {
      timing: "sleep 50ms 뒤 확인",
      portA: "포트 4318 (a)",
      portB: "포트 4318 (b)",
      random: "무작위 id",
      retryPlain: "replica 고르기",
      order: "빈 레지스트리 확인",
      tsDefault: "vitest 기본 순서",
      tsShuffle: "vitest --sequence.shuffle",
      goCount: "go test -count",
      goShuffle: "go test -shuffle=N",
      retry0: "retry 없음",
      retry2: "retry: 2",
      goAfter: "go test -race -shuffle=on",
    },
    runsSummary: (failedRuns: number, runs: number) =>
      `한 번 이상 실패한 실행 ${failedRuns}/${runs}`,
    orderSummary: "같은 테스트, 같은 코드, 순서만 다름",
    retryLegend: "두 번째 이상 시도에서 통과",
    retrySummary: (retried: number, failed: number) =>
      `retry: 2: 재시도 뒤 통과 ${retried}번, 실패 ${failed}번`,
    googleTests: "테스트 1,000개 (Google 글의 예)",
    googleSummary: "1.5%가 flaky면 약 15개가 실패",
    quarantined: "격리: 중요 경로에서 빼고 버그 등록",
    fixedSummary: "원인을 고친 뒤 실패한 실행 0",
  },
  en: {
    title: "The same code tested 200 times, as recorded (constructed example)",
    thumbTitle:
      "Rows of 200 runs on the same code with failed runs in red, then every run passing once the causes are fixed",
    runsOf: (runs: number) => `${runs} runs`,
    failed: (failed: number, runs: number) => `${failed}/${runs}`,
    rows: {
      timing: "check after sleep 50ms",
      portA: "port 4318 (a)",
      portB: "port 4318 (b)",
      random: "random id",
      retryPlain: "pick a replica",
      order: "registry starts empty",
      tsDefault: "vitest, default order",
      tsShuffle: "vitest --sequence.shuffle",
      goCount: "go test -count",
      goShuffle: "go test -shuffle=N",
      retry0: "no retry",
      retry2: "retry: 2",
      goAfter: "go test -race -shuffle=on",
    },
    runsSummary: (failedRuns: number, runs: number) =>
      `runs with any failure: ${failedRuns}/${runs}`,
    orderSummary: "Same test, same code, only the order differs",
    retryLegend: "passed on a later attempt",
    retrySummary: (retried: number, failed: number) =>
      `retry: 2: passed after a retry ${retried} times, failed ${failed}`,
    googleTests: "1,000 tests (the example in Google's post)",
    googleSummary: "At 1.5% flaky, about 15 fail",
    quarantined: "quarantine: off the critical path, bug filed",
    fixedSummary: "no failed run after fixing the causes",
  },
} as const satisfies Record<Locale, unknown>;
