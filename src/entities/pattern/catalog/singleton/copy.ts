import type { Locale } from "@/shared/i18n/locale";

/** Words on the singleton scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "인스턴스를 하나만 두는 방법과 그 비용을 lab에서 잰 모습",
    thumbTitle:
      "-shuffle 시드 20개로 테스트를 돌리자 싱글턴 저장소를 쓰는 쪽은 12번 실패하고, 저장소를 주입한 쪽은 모두 통과하는 모습",
    perRequestClient: "요청마다 새 http.Client",
    sharedClient: "공유 http.Client 하나",
    server: "테스트 서버",
    requests: (n: number) => `요청 ${n}번`,
    newConns: "새 연결",
    connSummary: (requests: number, conns: number) => `요청 ${requests}번, 새 연결 ${conns}개`,
    goroutine: (n: number) => `g${n}`,
    nilCheck: "instance == nil ?",
    onceValue: "sync.OnceValue",
    built: "생성",
    waiting: "대기",
    trialsLabel: (trials: number) => `${trials}회 시행`,
    multiBuilt: (multi: number, trials: number) => `2개 이상 생성: ${trials}회 중 ${multi}회`,
    raceVerdict: (reports: number, exit: number) => `-race: DATA RACE ${reports}건, exit ${exit}`,
    store: "flags 싱글턴",
    ownStore: "각자 NewStore()",
    alone: "따로",
    together: "함께",
    pass: "통과",
    fail: "실패",
    seeds: (n: number) => `-shuffle 1~${n}`,
    shuffleSummary: (fail: number, seeds: number) => `시드 ${seeds}개 중 ${fail}개 실패`,
    lintSummary: (global: number, injected: number) =>
      `gochecknoglobals: 싱글턴 ${global}건 / 주입 ${injected}건`,
  },
  en: {
    title: "Ways to keep one instance, and their cost, measured in the lab",
    thumbTitle:
      "Running the tests with -shuffle seeds 1 to 20 fails 12 times with a singleton flag store and never with an injected store",
    perRequestClient: "new http.Client per request",
    sharedClient: "one shared http.Client",
    server: "test server",
    requests: (n: number) => `${n} requests`,
    newConns: "new connections",
    connSummary: (requests: number, conns: number) =>
      `${requests} requests, ${conns} new connections`,
    goroutine: (n: number) => `g${n}`,
    nilCheck: "instance == nil ?",
    onceValue: "sync.OnceValue",
    built: "built",
    waiting: "waits",
    trialsLabel: (trials: number) => `${trials} trials`,
    multiBuilt: (multi: number, trials: number) => `built 2 or more: ${multi} of ${trials}`,
    raceVerdict: (reports: number, exit: number) => `-race: ${reports} DATA RACE, exit ${exit}`,
    store: "flags singleton",
    ownStore: "own NewStore()",
    alone: "alone",
    together: "together",
    pass: "pass",
    fail: "fail",
    seeds: (n: number) => `-shuffle 1 to ${n}`,
    shuffleSummary: (fail: number, seeds: number) => `${fail} of ${seeds} seeds fail`,
    lintSummary: (global: number, injected: number) =>
      `gochecknoglobals: singleton ${global} / injected ${injected}`,
  },
} as const satisfies Record<Locale, unknown>;
