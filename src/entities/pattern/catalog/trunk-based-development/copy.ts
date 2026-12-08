import type { Locale } from "@/shared/i18n/locale";

/** Words on the trunk-based-development scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "세 개발자의 5일 작업을 기능 브랜치와 트렁크로 합친 기록 (만든 예)",
    thumbTitle:
      "기능 브랜치는 며칠 동안 커밋을 모았다가 늦게 합쳐 충돌하고, 트렁크는 모든 변경을 그날 합치는 모습",
    day: (day: number) => `${day}일`,
    main: "main",
    featureMode: "기능 브랜치",
    trunkMode: "트렁크, 그날 합침",
    age: (hours: number) => `${hours}시간`,
    lines: (n: number) => `충돌 ${n}줄`,
    ageFail: "48시간 검사 실패",
    featureSummary: (merges: number, conflicted: number, lines: number) =>
      `병합 ${merges}번, 충돌 ${conflicted}번 ${lines}줄`,
    trunkSummary: (merges: number, maxAge: number) =>
      `병합 ${merges}번, 최장 ${maxAge}시간, 충돌 0`,
    probeTitle: "매일 저녁 main에서 50,000 장바구니 + SAVE90",
    flagOff: "플래그 꺼짐",
    flagOn: "플래그 켬",
    noCap: "상한 없음",
    flagSummary: "꺼 둔 동안 사용자 가격은 그대로",
    steps: ["Pricer로 감싸기", "bulkPricer 추가", "bulkPricer로 전환", "linePricer 삭제"],
    lineCount: (n: number) => `${n}줄`,
    testsGreen: "go test 통과",
    bbaSummary: "네 번 합치는 동안 main은 계속 초록",
    merges: "병합 수",
    flagRefs: "Flags.Coupons 참조",
    afterCleanup: (lines: number) => `6일째 정리 ${lines}줄 후 0`,
    feature: "기능 브랜치",
    trunk: "트렁크",
    refsIn: (refs: number, files: number) => `${refs}곳, 파일 ${files}개`,
  },
  en: {
    title:
      "Three developers' five days of work merged by feature branches and by trunk (constructed example)",
    thumbTitle:
      "Feature branches collect commits for days and merge late with conflicts, while trunk merges every change the same day",
    day: (day: number) => `day ${day}`,
    main: "main",
    featureMode: "feature branches",
    trunkMode: "trunk, merged same day",
    age: (hours: number) => `${hours}h`,
    lines: (n: number) => `${n} lines in conflict`,
    ageFail: "fails the 48 h check",
    featureSummary: (merges: number, conflicted: number, lines: number) =>
      `${merges} merges, ${conflicted} conflicted, ${lines} lines`,
    trunkSummary: (merges: number, maxAge: number) =>
      `${merges} merges, oldest ${maxAge} h, no conflicts`,
    probeTitle: "Every evening on main: a 50,000 cart with SAVE90",
    flagOff: "flag off",
    flagOn: "flag on",
    noCap: "no cap yet",
    flagSummary: "While off, users' prices stay the same",
    steps: ["wrap in Pricer", "add bulkPricer", "switch to it", "delete linePricer"],
    lineCount: (n: number) => `${n} lines`,
    testsGreen: "go test passed",
    bbaSummary: "main stayed green through four merges",
    merges: "merges",
    flagRefs: "Flags.Coupons references",
    afterCleanup: (lines: number) => `0 after a ${lines} line cleanup on day 6`,
    feature: "feature",
    trunk: "trunk",
    refsIn: (refs: number, files: number) => `${refs} in ${files} files`,
  },
} as const satisfies Record<Locale, unknown>;
