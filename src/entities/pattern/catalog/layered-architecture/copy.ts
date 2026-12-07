import type { Outcome, SceneId } from "@/entities/pattern/catalog/layered-architecture/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the layered architecture scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "계층형 아키텍처 시뮬레이션",
    band: { presentation: "표현", business: "비즈니스", data: "데이터 접근", db: "" },
    box: {
      http: "HTTP 핸들러",
      cli: "리포트 CLI",
      controller: "컨트롤러",
      service: "MemberService",
      repository: "MemberRepository",
      db: "DB",
    } as Record<string, string>,
    rule: (goldAt: number) => `gold >= ${goldAt.toLocaleString("en-US")}`,
    pass: "통과만",
    method: {
      getMember: "get",
      listMembers: "list",
      createMember: "create",
      addPoints: "points",
      renameMember: "rename",
      deleteMember: "delete",
    } as Record<string, string>,
    ruleTag: "규칙",
    sqlTag: "SQL",
    counter: {
      closed: (n: number, of: number) => `통과만 하는 메서드 ${n}/${of}`,
      open: (n: number) => `건너뛴 호출 ${n}`,
      ripple: (n: number) => `고친 파일 ${n}`,
    },
    steps: {
      call: (from: string, grade?: string) =>
        grade ? `${from}: 1,500점 회원은 ${grade}` : `${from}의 요청`,
      change: (where: string) => `${where}의 규칙만 gold >= 2,000으로 고침`,
      method: (name: string, pass: boolean) =>
        pass ? `${name}: 저장소 호출을 그대로 넘김` : `${name}: 규칙을 적용`,
      skip: "표현이 데이터 접근을 직접 호출",
      edit: (file: string) => `${file}에 nickname 추가`,
      newField: "nickname이 응답까지 나옴",
      import: "memberRepository.ts가 presentation/dto를 import",
      check: {
        tsc: (caught: boolean) => (caught ? "tsc: 오류" : "tsc: 오류 0"),
        eslint: (caught: boolean) =>
          caught ? "ESLint: no-restricted-imports 1건" : "ESLint: 통과",
        "go build": (caught: boolean) => (caught ? "go build: 실패" : "go build: 통과"),
        depguard: (caught: boolean) => (caught ? "depguard: 1건" : "depguard: 통과"),
      },
    },
    outcome: {
      mismatch: "HTTP는 silver, 리포트는 gold",
      "one-place": "한 곳만 고쳐 둘 다 silver",
      "pass-through": "6개 중 3개가 넘기기만 함",
      skipped: "통과 0개, 대신 표현이 데이터에 의존",
      rippled: "필드 하나에 파일 4개",
      caught: "컴파일은 통과, 린터가 막음",
    } satisfies Record<Outcome, string>,
    setup: {
      mixed: "계층 없음: 핸들러마다 규칙과 SQL",
      layered: "닫힌 세 계층",
      closed: "닫힌 계층: 모든 호출이 비즈니스를 지남",
      open: "열린 계층: 단순 호출은 건너뜀",
      ripple: "nickname 필드 추가",
      guard: "위쪽 import 하나",
    } satisfies Record<SceneId, string>,
  },
  en: {
    title: "Layered architecture simulation",
    band: { presentation: "Presentation", business: "Business", data: "Data access", db: "" },
    box: {
      http: "HTTP handler",
      cli: "Report CLI",
      controller: "Controller",
      service: "MemberService",
      repository: "MemberRepository",
      db: "DB",
    } as Record<string, string>,
    rule: (goldAt: number) => `gold >= ${goldAt.toLocaleString("en-US")}`,
    pass: "forwards",
    method: {
      getMember: "get",
      listMembers: "list",
      createMember: "create",
      addPoints: "points",
      renameMember: "rename",
      deleteMember: "delete",
    } as Record<string, string>,
    ruleTag: "rule",
    sqlTag: "SQL",
    counter: {
      closed: (n: number, of: number) => `Pass-through methods ${n}/${of}`,
      open: (n: number) => `Skipping calls ${n}`,
      ripple: (n: number) => `Files edited ${n}`,
    },
    steps: {
      call: (from: string, grade?: string) =>
        grade ? `${from}: a 1,500-point member is ${grade}` : `${from} sends a request`,
      change: (where: string) => `Only ${where}'s rule moves to gold >= 2,000`,
      method: (name: string, pass: boolean) =>
        pass ? `${name}: forwards to the repository` : `${name}: applies a rule`,
      skip: "Presentation calls data access directly",
      edit: (file: string) => `${file} gets nickname`,
      newField: "nickname reaches the response",
      import: "memberRepository.ts imports presentation/dto",
      check: {
        tsc: (caught: boolean) => (caught ? "tsc: error" : "tsc: 0 errors"),
        eslint: (caught: boolean) =>
          caught ? "ESLint: 1 no-restricted-imports" : "ESLint: passes",
        "go build": (caught: boolean) => (caught ? "go build: fails" : "go build: passes"),
        depguard: (caught: boolean) => (caught ? "depguard: 1 issue" : "depguard: passes"),
      },
    },
    outcome: {
      mismatch: "HTTP says silver, report says gold",
      "one-place": "One edit, both say silver",
      "pass-through": "3 of 6 only forward",
      skipped: "No pass-through, but presentation needs data",
      rippled: "One field, 4 files",
      caught: "Compiles, the linter stops it",
    } satisfies Record<Outcome, string>,
    setup: {
      mixed: "No layers: rules and SQL in each handler",
      layered: "Three closed layers",
      closed: "Closed layers: every call passes business",
      open: "Open layers: simple calls skip it",
      ripple: "Adding a nickname field",
      guard: "One upward import",
    } satisfies Record<SceneId, string>,
  },
} as const satisfies Record<Locale, unknown>;
