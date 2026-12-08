import type { Locale } from "@/shared/i18n/locale";

/** Words on the continuous-integration scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "네 개발자가 5일 동안 쓴 변경을 매일 합칠 때와 일주일 뒤 합칠 때 (만든 예)",
    thumbTitle:
      "같은 작업을 매일 합치면 작은 충돌이 그날그날 풀리고, 일주일 뒤 합치면 더 많은 줄이 마지막 날 한꺼번에 충돌하는 모습",
    day: (day: number) => `${day}일`,
    main: "main",
    daily: "매일 합침",
    weekly: "5일째 합침",
    branchGreen: "브랜치 빌드 초록",
    lines: (n: number) => `${n}줄`,
    weeklySummary: (merges: number, conflicted: number, lines: number) =>
      `${merges}번 합침, ${conflicted}번 충돌, ${lines}줄`,
    dailySummary: (merges: number, conflicted: number, lines: number) =>
      `${merges}번 합침, ${conflicted}번 충돌, ${lines}줄`,
    rowRename: "이름 변경",
    rowLine: "배송 기준",
    rename: "ana: price.Total 이름 바꿈",
    callers: "cho: 옛 이름으로 호출",
    edgeTest: "ben: 기준 아래 테스트",
    lineMoved: "dan: 무료 배송 기준 낮춤",
    found: (day: number) => `${day}일째 발견`,
    sites: (n: number) => `호출 ${n}곳`,
    semanticSummary: (daily: number, weekly: number) =>
      `고친 호출: 매일 ${daily}곳, 5일째 ${weekly}곳`,
    steps: { Vet: "go vet", Build: "go build", Test: "go test" } as Record<string, string>,
    merging: (day: number, dev: string) => `${day}일째 ${dev} 병합`,
    rebuilt: "고친 뒤 다시 빌드",
    gateSummary: (builds: number, red: number) =>
      `통합 빌드 ${builds}번, 빨강 ${red}번, main은 계속 초록`,
    withTest: "ben의 테스트 있음",
    withoutTest: "테스트 없음",
    untestedSummary: "테스트가 없으면 같은 변경도 초록",
  },
  en: {
    title:
      "Four developers' five days of changes, merged every day and merged after a week (constructed example)",
    thumbTitle:
      "The same work merged daily resolves small conflicts day by day; merged after a week, more lines conflict at once on the last day",
    day: (day: number) => `day ${day}`,
    main: "main",
    daily: "merged daily",
    weekly: "merged on day 5",
    branchGreen: "branch builds green",
    lines: (n: number) => `${n} lines`,
    weeklySummary: (merges: number, conflicted: number, lines: number) =>
      `${merges} merges, ${conflicted} conflicted, ${lines} lines`,
    dailySummary: (merges: number, conflicted: number, lines: number) =>
      `${merges} merges, ${conflicted} conflicted, ${lines} lines`,
    rowRename: "rename",
    rowLine: "free line",
    rename: "ana: renames price.Total",
    callers: "cho: calls the old name",
    edgeTest: "ben: test below the line",
    lineMoved: "dan: lowers free shipping",
    found: (day: number) => `found day ${day}`,
    sites: (n: number) => `${n} call ${n === 1 ? "site" : "sites"}`,
    semanticSummary: (daily: number, weekly: number) =>
      `call sites fixed: daily ${daily}, day 5 ${weekly}`,
    steps: { Vet: "go vet", Build: "go build", Test: "go test" } as Record<string, string>,
    merging: (day: number, dev: string) => `day ${day}, ${dev} merges`,
    rebuilt: "rebuilt after the fix",
    gateSummary: (builds: number, red: number) =>
      `${builds} integration builds, ${red} red, main stayed green`,
    withTest: "with ben's test",
    withoutTest: "no test",
    untestedSummary: "Without the test, the same change is green",
  },
} as const satisfies Record<Locale, unknown>;
