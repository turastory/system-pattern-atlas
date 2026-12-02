import { VERIFIED } from "@/entities/pattern/catalog/connection-pool-exhaustion/verifiedRuns";
import type { Locale } from "@/shared/i18n/locale";

/** Recorded HikariCP and PostgreSQL runs that the stage quotes (research/verify/...). */
const versions = VERIFIED.versions ?? {};
const timeoutRun = VERIFIED.timeout ?? {};
const leakRun = VERIFIED.leak ?? {};
const capRun = VERIFIED["max-connections"] ?? {};
const ON = `HikariCP ${versions.hikaricp_jar} + PostgreSQL ${(versions.postgres_image ?? "").split(":")[1]}`;
/** The recorded message without the run's pool name. */
const MESSAGE = (timeoutRun["borrower.message"] ?? "").replace(/^\S+ - /, "");
const LEAK_AFTER_MS =
  Number.parseInt(leakRun["log.0"] ?? "0", 10) - Number(leakRun["leaked.borrowed_ms"] ?? 0);
const CAP = {
  max: capRun.max_connections,
  reserved: capRun.superuser_reserved_connections,
  opened: capRun["app.opened"],
  next: Number(capRun["app.opened"]) + 1,
  sqlstate: capRun["app.refused_sqlstate"],
};

/** Words on the connection pool exhaustion stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "커넥션 풀 고갈 시뮬레이션",
    db: "PostgreSQL",
    orders: "/orders",
    reports: "/reports",
    query: (ms: string) => `쿼리 ${ms}`,
    ordersLatency: "/orders 응답",
    running: "DB 실행 중 쿼리",
    sessions: (open: number, max: number) => `세션 ${open}/${max}`,
    maxConnections: (max: number) => `max_connections ${max}`,
    inUse: (used: number, size: number) => `${used}/${size}`,
    reportsPool: (used: number, size: number) => `reports ${used}/${size}`,
    waiting: (count: number) => `대기 ${count}`,
    connectionTimeout: (value: string) => `connectionTimeout ${value}`,
    leakWarnings: (count: number) => `누수 경고 ${count}`,
    cancelled: (count: number) => `statement_timeout 취소 ${count}`,
    steps: {
      slow: "/reports 쿼리 8s",
      leak: "close() 누락",
      full: "풀 가득",
      waiting: (count: number) => `/orders 대기 ${count}`,
      timeout: "타임아웃 실패",
    },
    status: {
      held: "/orders 쿼리 속도 유지",
      waiting: "/orders가 커넥션 대기 중",
      "timing-out": "connectionTimeout 초과로 실패",
    },
    logTitle: "HikariCP 로그",
    logIdle: "경고 없음",
    leakLog: "WARN ProxyLeakTask - Connection leak detection triggered",
    logTip: `실측(${ON}, maximumPoolSize=2, connectionTimeout=1000): "${MESSAGE}". 이 시뮬레이션은 같은 형식의 메시지를 만듭니다. 누수 경고는 실측에서 빌린 지 ${LEAK_AFTER_MS}ms 뒤에 찍혔고, 커넥션은 돌아오지 않았습니다.`,
    chartTitle: "/orders 평균 응답 시간, 최근 30초",
    legendLatency: "/orders 평균 응답",
    legendPoolTimeout: "connectionTimeout 실패",
    legendCancel: "statement_timeout 취소",
    legendLeak: "누수 경고",
    modelSpec: "/orders 100/s 20ms  /reports 2/s",
    modelTip:
      "이 시뮬레이션은 앱 인스턴스 하나와 풀 하나입니다. 칸 하나가 커넥션 하나이고, 글자는 쥔 엔드포인트입니다(O /orders, R /reports). 돌려받은 커넥션은 가장 오래 기다린 요청에 넘깁니다. HikariCP는 막 빌리러 온 요청이 유휴 커넥션을 먼저 가져갈 수 있어 이 순서가 엄격하지 않습니다. DB는 몇 개를 함께 실행해도 쿼리 시간이 같습니다.",
    poolTitle: "HikariCP 풀",
    poolSize: "풀 크기",
    poolSizeTip: "앱 인스턴스 하나가 여는 커넥션 수입니다(기본 10).",
    waitLimit: "커넥션 대기",
    waitLimitTip:
      "커넥션을 기다리는 최대 시간입니다(기본 30000ms). 넘으면 SQLTransientConnectionException으로 실패합니다. HikariCP는 250ms보다 작은 값을 거부합니다.",
    leak: "누수 감지",
    leakTip:
      "커넥션이 이 시간보다 오래 나가 있으면 스택 트레이스를 WARN으로 남깁니다. 커넥션을 돌려받지는 않습니다.",
    off: "끔",
    splitTitle: "풀 나누기",
    split: "/reports 전용 풀",
    splitSpec: "poolName reports  maximumPoolSize 3",
    splitTip:
      "/reports가 커넥션 3개짜리 풀을 따로 씁니다. 이 시뮬레이션에서 /orders는 20ms를 유지하고 /reports만 줄을 섭니다.",
    pgTitle: "PostgreSQL",
    pgTip: `max_connections는 서버 쪽 한도입니다(기본 100, 그중 superuser_reserved_connections 3개는 슈퍼유저 몫). 모든 인스턴스의 풀 합이 이보다 작아야 합니다. 실측(${ON}): max_connections=${CAP.max}, 예약 ${CAP.reserved}이면 일반 롤은 ${CAP.opened}개까지 열렸고 ${CAP.next}번째는 SQLSTATE ${CAP.sqlstate}로 거절됐습니다.`,
    statementTimeout: "문장 제한",
    statementTimeoutTip:
      "이보다 오래 걸리는 문장을 취소합니다(기본 0, 꺼짐). 취소된 커넥션은 풀로 돌아갑니다.",
    faultTitle: "장애와 감지",
    faultTip: "고른 장애가 2초에 시작합니다.",
    trigger: "계기",
    triggers: { slow: "/reports 쿼리 8s", leak: "누수 1/50" },
    triggersTip:
      "느린 쿼리: /reports 쿼리가 200ms에서 8초가 됩니다. 누수: /orders 50건 중 1건이 close()를 건너뜁니다.",
    story: {
      at: (seconds: string) => `${seconds}초`,
      steady: "정상",
      running: (count: number) => `실행 ${count}`,
      failed: "/orders 실패",
      waiting: "커넥션 대기",
      reportsWaiting: "/reports 대기",
      cancelled: "문장 취소",
      leaks: "누수 경고",
    },
    related: "관련 항목",
    links: {
      bulkhead: "벌크헤드",
      timeout: "타임아웃",
      "cascading-failure": "연쇄 장애",
    },
  },
  en: {
    title: "Connection pool exhaustion simulation",
    db: "PostgreSQL",
    orders: "/orders",
    reports: "/reports",
    query: (ms: string) => `query ${ms}`,
    ordersLatency: "/orders latency",
    running: "Queries running in DB",
    sessions: (open: number, max: number) => `sessions ${open}/${max}`,
    maxConnections: (max: number) => `max_connections ${max}`,
    inUse: (used: number, size: number) => `${used}/${size}`,
    reportsPool: (used: number, size: number) => `reports ${used}/${size}`,
    waiting: (count: number) => `waiting ${count}`,
    connectionTimeout: (value: string) => `connectionTimeout ${value}`,
    leakWarnings: (count: number) => `leak warnings ${count}`,
    cancelled: (count: number) => `statement_timeout cancels ${count}`,
    steps: {
      slow: "/reports query 8s",
      leak: "close() skipped",
      full: "pool full",
      waiting: (count: number) => `/orders waiting ${count}`,
      timeout: "timed out",
    },
    status: {
      held: "/orders at query speed",
      waiting: "/orders waiting for a connection",
      "timing-out": "failing past connectionTimeout",
    },
    logTitle: "HikariCP log",
    logIdle: "no warnings",
    leakLog: "WARN ProxyLeakTask - Connection leak detection triggered",
    logTip: `Observed on ${ON} (maximumPoolSize=2, connectionTimeout=1000): "${MESSAGE}". This simulation builds the same message. In that run the leak warning came ${LEAK_AFTER_MS} ms after the borrow, and the connection never came back.`,
    chartTitle: "/orders mean latency, last 30 s",
    legendLatency: "/orders mean latency",
    legendPoolTimeout: "connectionTimeout failure",
    legendCancel: "statement_timeout cancel",
    legendLeak: "Leak warning",
    modelSpec: "/orders 100/s 20ms  /reports 2/s",
    modelTip:
      "In this simulation there is one app instance with one pool. Each cell is a connection, and its letter is the endpoint holding it (O /orders, R /reports). A returned connection goes to the request that has waited longest. HikariCP is not that strict: a borrower that just arrived can take an idle connection first. The database runs queries in the same time however many run at once.",
    poolTitle: "HikariCP pool",
    poolSize: "Pool size",
    poolSizeTip: "Connections one app instance opens (default 10).",
    waitLimit: "Wait for a connection",
    waitLimitTip:
      "The longest a request waits for a connection (default 30000 ms). After that it fails with SQLTransientConnectionException. HikariCP rejects values under 250 ms.",
    leak: "Leak detection",
    leakTip:
      "Logs a stack trace at WARN when a connection has been out longer than this. It does not take the connection back.",
    off: "off",
    splitTitle: "Split the pool",
    split: "Pool for /reports",
    splitSpec: "poolName reports  maximumPoolSize 3",
    splitTip:
      "/reports gets its own pool of 3 connections. In this simulation /orders stays at 20 ms and only /reports queue up.",
    pgTitle: "PostgreSQL",
    pgTip: `max_connections is the server-side ceiling (default 100, of which superuser_reserved_connections 3 are for superusers). The pools of every instance together must stay below it. Observed on ${ON}: with max_connections=${CAP.max} and ${CAP.reserved} reserved, an ordinary role opened ${CAP.opened} connections and connection ${CAP.next} was refused with SQLSTATE ${CAP.sqlstate}.`,
    statementTimeout: "Statement limit",
    statementTimeoutTip:
      "Cancels statements that run longer than this (default 0, off). A cancelled connection goes back to the pool.",
    faultTitle: "Fault and detection",
    faultTip: "The chosen fault starts at 2 s.",
    trigger: "Trigger",
    triggers: { slow: "/reports query 8s", leak: "Leak 1/50" },
    triggersTip:
      "Slow query: the /reports query goes from 200 ms to 8 s. Leak: one /orders request in 50 skips close().",
    story: {
      at: (seconds: string) => `${seconds} s`,
      steady: "steady",
      running: (count: number) => `running ${count}`,
      failed: "/orders failed",
      waiting: "Waiting",
      reportsWaiting: "/reports waiting",
      cancelled: "Cancelled",
      leaks: "Leak warnings",
    },
    related: "Related",
    links: {
      bulkhead: "Bulkhead",
      timeout: "Timeout",
      "cascading-failure": "Cascading failure",
    },
  },
} as const satisfies Record<Locale, unknown>;
