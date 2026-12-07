import type {
  Outcome,
  SceneId,
  TestRow,
  Wiring,
} from "@/entities/pattern/catalog/dependency-injection/simulation";
import type { TestName } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the dependency injection scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "의존성 주입 시뮬레이션",
    setup: {
      hidden: "SignupService가 의존 객체를 직접 만듦",
      injected: "SignupService가 생성자로 의존 객체를 받음",
      root: "메일 발송을 아웃박스 테이블로 바꿈",
      container: "InviteService에 새 의존 LinkSigner, 등록은 빠뜨림",
      locator: "InviteService에 새 의존 LinkSigner, 등록은 빠뜨림",
    } satisfies Record<SceneId, string>,
    test: {
      "stores a new user": "새 사용자 저장",
      "rejects a duplicate": "중복 이메일 거절",
      "rejects an invalid email": "잘못된 이메일 거절",
      "sends a welcome mail": "환영 메일 발송",
      "ends the trial 14 days later across a leap day": "윤일을 넘는 14일 체험 기간",
      "keeps the user when mail fails": "메일이 실패해도 사용자 유지",
    } satisfies Record<TestName, string>,
    running: (name: string) => `테스트: ${name}`,
    row: {
      hiddenNoInfra: "인프라 없이",
      hiddenInfra: "DB, 메일 API와",
      injectedFakes: "가짜 주입",
      injectedIntegration: "실제 구현과",
    } satisfies Record<TestRow, string>,
    median: (ms: number) => `중앙값 ${ms}ms`,
    hiddenLines: ["new SqliteUserStore()", "new HttpMailer()", "Date.now()"],
    injectedLines: ["constructor(", "  store, mailer, clock", ")"],
    deps: {
      hidden: ["SQLite users", "메일 API", "시스템 시계"],
      fakes: ["MemoryUserStore", "FakeMailer", "고정 시계"],
      real: ["SqliteUserStore", "HttpMailer", "고정 시계"],
    },
    missing: "없음",
    root: "main.ts",
    rootRole: "조립 지점",
    swap: {
      steps: [
        "main.ts에서 mailer 한 줄을 고침",
        "HttpMailer 대신 OutboxMailer",
        "SignupService가 새 mailer를 받음",
        "PasswordResetService가 새 mailer를 받음",
        "InviteService가 새 mailer를 받음",
      ],
      injected: (edited: number, added: number) =>
        `주입: 고친 파일 ${edited}개, 새 파일 ${added}개`,
      hidden: (edited: number, added: number) =>
        `직접 생성: 고친 파일 ${edited}개, 새 파일 ${added}개`,
    },
    stage: { compile: "컴파일", startup: "시작" } as Record<string, string>,
    invite: "초대",
    wiring: {
      manual: "수동 조립",
      container: "컨테이너",
      locator: "로케이터",
    } satisfies Record<Wiring, string>,
    stageCaption: (stage: string) =>
      stage === "compile"
        ? "tsc로 타입 검사"
        : stage === "startup"
          ? "앱 시작"
          : `요청 ${stage.slice(8)}`,
    found: {
      manual: "수동 조립: tsc TS2554, 인자 2개가 필요",
      container: "컨테이너: 시작할 때 no provider for linkSigner",
      locator: (n: number) => `로케이터: ${n}번째 요청(첫 초대)에서 실패`,
    },
    outcome: {
      "needs-infra": "인프라 없이 1/6, 있어도 5/6",
      "runs-anywhere": "어디서나 6/6",
      "one-file": "main.ts 한 곳만 고침",
      "at-startup": "컴파일은 통과, 시작할 때 발견",
      "at-request": "시작도 통과, 요청 6에서 발견",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Dependency injection simulation",
    setup: {
      hidden: "SignupService builds its own dependencies",
      injected: "SignupService takes them in its constructor",
      root: "Mail goes to an outbox table instead",
      container: "InviteService needs a new LinkSigner, never registered",
      locator: "InviteService needs a new LinkSigner, never registered",
    } satisfies Record<SceneId, string>,
    test: {
      "stores a new user": "stores a new user",
      "rejects a duplicate": "rejects a duplicate email",
      "rejects an invalid email": "rejects an invalid email",
      "sends a welcome mail": "sends a welcome mail",
      "ends the trial 14 days later across a leap day": "14-day trial across a leap day",
      "keeps the user when mail fails": "keeps the user when mail fails",
    } satisfies Record<TestName, string>,
    running: (name: string) => `Test: ${name}`,
    row: {
      hiddenNoInfra: "no infrastructure",
      hiddenInfra: "with DB, mail API",
      injectedFakes: "fakes injected",
      injectedIntegration: "real parts",
    } satisfies Record<TestRow, string>,
    median: (ms: number) => `median ${ms} ms`,
    hiddenLines: ["new SqliteUserStore()", "new HttpMailer()", "Date.now()"],
    injectedLines: ["constructor(", "  store, mailer, clock", ")"],
    deps: {
      hidden: ["SQLite users", "mail API", "system clock"],
      fakes: ["MemoryUserStore", "FakeMailer", "fixed clock"],
      real: ["SqliteUserStore", "HttpMailer", "fixed clock"],
    },
    missing: "missing",
    root: "main.ts",
    rootRole: "composition root",
    swap: {
      steps: [
        "One mailer line changes in main.ts",
        "OutboxMailer instead of HttpMailer",
        "SignupService gets the new mailer",
        "PasswordResetService gets the new mailer",
        "InviteService gets the new mailer",
      ],
      injected: (edited: number, added: number) =>
        `Injected: ${edited} file edited, ${added} added`,
      hidden: (edited: number, added: number) =>
        `Built inside: ${edited} files edited, ${added} added`,
    },
    stage: { compile: "tsc", startup: "start" } as Record<string, string>,
    invite: "invite",
    wiring: {
      manual: "manual",
      container: "container",
      locator: "locator",
    } satisfies Record<Wiring, string>,
    stageCaption: (stage: string) =>
      stage === "compile"
        ? "Type check with tsc"
        : stage === "startup"
          ? "App starts"
          : `Request ${stage.slice(8)}`,
    found: {
      manual: "manual: tsc TS2554, expected 2 arguments",
      container: "container: at startup, no provider for linkSigner",
      locator: (n: number) => `locator: fails on request ${n}, the first invite`,
    },
    outcome: {
      "needs-infra": "1/6 without infrastructure, 5/6 with it",
      "runs-anywhere": "6/6 anywhere",
      "one-file": "Only main.ts changed",
      "at-startup": "Compiles, found at startup",
      "at-request": "Starts too, found on request 6",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
