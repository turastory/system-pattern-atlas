import type { Locale } from "@/shared/i18n/locale";

/** Words on the test-pyramid scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "체크아웃 서비스 하나를 세 스위트로 테스트한 기록 (만든 예)",
    thumbTitle:
      "pricing에 버그를 심었을 때 cone은 E2E 줄에서, pyramid는 버그가 있는 단위 줄에서 테스트가 실패하는 모습",
    level: { E2E: "E2E", Service: "서비스", Unit: "단위" },
    pkgOf: { E2E: "httpapi", Service: "checkout", Unit: "pricing, store" },
    shape: (total: number, unit: number, service: number, e2e: number) =>
      `테스트 ${total}개: 단위 ${unit}, 서비스 ${service}, E2E ${e2e}`,
    time: (us: number) => `한 번 실행 중앙값 ${us}µs`,
    bug: {
      cap: "cap: 할인 상한 빠짐",
      boundary: "boundary: 무료 배송 기준 어긋남",
      wiring: "wiring: 쿠폰 JSON 필드 이름",
      save: "save: 금액 전에 저장",
    },
    bugIn: (pkg: string) => `버그 위치 ${pkg}`,
    result: (failed: number, inPkg: number) =>
      failed === 0 ? "실패 0개: 놓침" : `실패 ${failed}개, 버그 패키지 안 ${inPkg}개`,
    tableHead: ["버그", "실패", "버그 패키지 안"],
    summary: (caught: number, failed: number, inPkg: number) =>
      `잡은 버그 ${caught}/4, 실패 ${failed}개 중 버그 패키지 안 ${inPkg}개`,
    refactor: (added: number, removed: number) => `pricing.go 리팩터링 +${added} -${removed}`,
    broken: (n: number) => (n === 0 ? "깨진 테스트 0개" : `돌지 못함 ${n}개`),
    refactorSummary: (n: number, referencing: number) =>
      `unit: 빌드 실패로 ${n}개 못 돎, ${referencing}개가 없어진 도우미 호출`,
    stage: { unit: "unit 작업", e2e: "e2e 작업 (needs: unit)" },
    passed: (n: number) => `통과 ${n}`,
    skipped: (n: number) => `건너뜀 ${n}`,
    pipelineSummary: "빠른 단위 테스트가 먼저, E2E는 그다음",
  },
  en: {
    title: "One checkout service tested by three suites (constructed example)",
    thumbTitle:
      "With a bug in pricing, the cone fails tests in its E2E row and the pyramid in the unit row that holds the bug",
    level: { E2E: "E2E", Service: "service", Unit: "unit" },
    pkgOf: { E2E: "httpapi", Service: "checkout", Unit: "pricing, store" },
    shape: (total: number, unit: number, service: number, e2e: number) =>
      `${total} tests: unit ${unit}, service ${service}, E2E ${e2e}`,
    time: (us: number) => `one run, median ${us} µs`,
    bug: {
      cap: "cap: no discount cap",
      boundary: "boundary: free shipping threshold",
      wiring: "wiring: coupon JSON field name",
      save: "save: stored before amounts",
    },
    bugIn: (pkg: string) => `bug in ${pkg}`,
    result: (failed: number, inPkg: number) =>
      failed === 0 ? "0 failed: missed" : `${failed} failed, ${inPkg} in the bug's package`,
    tableHead: ["bug", "failed", "in bug's package"],
    summary: (caught: number, failed: number, inPkg: number) =>
      `caught ${caught}/4; ${inPkg} of ${failed} failures in the bug's package`,
    refactor: (added: number, removed: number) => `pricing.go refactor +${added} -${removed}`,
    broken: (n: number) => (n === 0 ? "0 tests broken" : `${n} could not run`),
    refactorSummary: (n: number, referencing: number) =>
      `unit: ${n} not run (build failed), ${referencing} call removed helpers`,
    stage: { unit: "unit job", e2e: "e2e job (needs: unit)" },
    passed: (n: number) => `passed ${n}`,
    skipped: (n: number) => `skipped ${n}`,
    pipelineSummary: "fast unit tests first, E2E after",
  },
} as const satisfies Record<Locale, unknown>;
