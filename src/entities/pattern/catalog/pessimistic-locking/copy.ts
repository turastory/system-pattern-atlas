import type { Locale } from "@/shared/i18n/locale";

/** Words on the pessimistic locking stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "비관적 잠금 시뮬레이션",
    waits: "대기",
    notes: {
      none: "0행",
      wait: "대기",
      skip: "건너뜀",
    },
    outcome: "T2의 잠금 요청",
    outcomes: {
      running: "-",
      waiting: "잠금 대기",
      granted: "바로 잠금",
      shared: "공유 잠금",
      waited: "대기 후 잠금",
      "skipped-to-next": "잠긴 행 건너뜀",
      "nowait-error": "즉시 실패",
      timeout: "대기 시간 초과",
      deadlock: "교착 상태",
      "serialization-failure": "직렬화 실패",
    },
    outcomeSub: {
      waiting: (session: string, verb: string, holder: string) =>
        `${session} ${verb}, ${holder} 커밋까지 대기`,
      granted: (rows: string) => `${rows} 바로 받음`,
      shared: (ms: number) => (ms > 0 ? `T2 UPDATE ${ms} ms 대기` : "T1, T2 모두 FOR SHARE"),
      waited: (rows: string, ms: number) => `${ms} ms 뒤 ${rows} 받음`,
      skipped: (rows: string, laterMs: number) =>
        laterMs > 0 ? `${rows} 받음, UPDATE ${laterMs} ms 대기` : `기다리지 않고 ${rows} 받음`,
      nowait: (code: string) => `ERROR ${code}, 기다리지 않음`,
      timeout: (code: string, ms: number) => `${ms} ms 뒤 ERROR ${code}`,
      deadlock: (code: string) => `ERROR ${code}, T2 전체 롤백`,
      serialization: (code: string, ms: number) => `${ms} ms 대기 후 ERROR ${code}`,
    },
    observed: (version: string) => `${version}에서 관찰`,
    status: {
      step: (step: number, total: number) => `${step}/${total}단계`,
    },
    pendingBy: (session: string) => `${session} 미커밋`,
    waiter: (session: string) => `${session} 대기`,
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    isolation: "격리 수준",
    isolationTip:
      "기록한 격리 수준만 고를 수 있습니다. PostgreSQL REPEATABLE READ에서 FOR UPDATE로 기다린 쪽은 40001로 되돌려집니다.",
    rowTitle: "한 행 잠그기",
    request: "T2 요청",
    requests: {
      wait: "FOR UPDATE",
      nowait: "NOWAIT",
      "lock-timeout": "타임아웃 1초",
      "for-share": "FOR SHARE",
    },
    requestTip: {
      wait: "T1이 잠근 행을 T2도 FOR UPDATE로 읽습니다. T2는 T1이 커밋할 때까지 기다린 뒤 새 값을 읽습니다.",
      nowait: "잠긴 행을 만나면 기다리지 않고 바로 오류를 냅니다.",
      "lock-timeout":
        "T2가 대기 시간 상한을 1초로 두고 FOR UPDATE를 보냅니다. 실패 뒤 같은 트랜잭션에서 SELECT를 한 번 더 보냅니다.",
      "for-share":
        "두 트랜잭션이 FOR SHARE로 같은 행을 함께 잠급니다. 한쪽이 UPDATE하려면 상대의 공유 잠금이 풀려야 합니다.",
    },
    queueTitle: "작업 큐와 잠금 범위",
    queue: "jobs 큐",
    queues: { "queue-for-update": "FOR UPDATE", "skip-locked": "SKIP LOCKED" },
    queueSpec: "ORDER BY id LIMIT 1",
    queueTip: {
      "queue-for-update": "두 작업자가 status = 'queued'인 첫 일감을 FOR UPDATE로 가져갑니다.",
      "skip-locked": "다른 트랜잭션이 잠근 행을 건너뛰고 다음 일감을 가져갑니다.",
    },
    scope: "owner로 조회",
    scopes: { "scope-no-index": "인덱스 없음", "scope-index": "인덱스" },
    scopeSpec: "WHERE owner = 'alice'",
    scopeTip:
      "T1이 alice 행을 owner 컬럼으로 잠그고, T2가 bob 행(id = 2)을 NOWAIT로 잠급니다. InnoDB는 조회가 훑은 인덱스 레코드를 잠급니다.",
    related: "함께 볼 항목",
    links: {
      "optimistic-locking": "낙관적 잠금",
      deadlock: "교착 상태",
      "lost-update": "갱신 손실",
    },
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. T1은 잠금을 1.5초 쥔 뒤 쓰고 커밋합니다. 짧은 간격은 읽기 쉽게 늘려 재생하고, ms 값은 기록 그대로입니다.",
    thumb: {
      wait: "T2 대기",
      balance: "balance",
    },
    story: {
      holds: (session: string, mode: string) => `${session} ${mode}`,
      scanned: (session: string) => `${session} 훑어서 잠금`,
    },
  },
  en: {
    title: "Pessimistic locking simulation",
    waits: "wait",
    notes: {
      none: "0 rows",
      wait: "wait",
      skip: "skipped",
    },
    outcome: "T2's lock request",
    outcomes: {
      running: "-",
      waiting: "Waiting for lock",
      granted: "Locked at once",
      shared: "Shared lock",
      waited: "Locked after wait",
      "skipped-to-next": "Skipped locked row",
      "nowait-error": "Failed at once",
      timeout: "Lock wait timeout",
      deadlock: "Deadlock",
      "serialization-failure": "Serialization failure",
    },
    outcomeSub: {
      waiting: (session: string, verb: string, holder: string) =>
        `${session} ${verb} waits for ${holder} to commit`,
      granted: (rows: string) => `got ${rows} at once`,
      shared: (ms: number) =>
        ms > 0 ? `T2 UPDATE waited ${ms} ms` : "T1 and T2 both hold FOR SHARE",
      waited: (rows: string, ms: number) => `got ${rows} after ${ms} ms`,
      skipped: (rows: string, laterMs: number) =>
        laterMs > 0 ? `got ${rows}, UPDATE waited ${laterMs} ms` : `got ${rows} without waiting`,
      nowait: (code: string) => `ERROR ${code}, no wait`,
      timeout: (code: string, ms: number) => `ERROR ${code} after ${ms} ms`,
      deadlock: (code: string) => `ERROR ${code}, T2 rolled back`,
      serialization: (code: string, ms: number) => `ERROR ${code} after a ${ms} ms wait`,
    },
    observed: (version: string) => `observed on ${version}`,
    status: {
      step: (step: number, total: number) => `step ${step}/${total}`,
    },
    pendingBy: (session: string) => `${session} uncommitted`,
    waiter: (session: string) => `${session} waits`,
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    isolation: "Isolation level",
    isolationTip:
      "Only recorded levels can be picked. In PostgreSQL REPEATABLE READ, the side that waited on FOR UPDATE is rolled back with 40001.",
    rowTitle: "Locking one row",
    request: "T2 request",
    requests: {
      wait: "FOR UPDATE",
      nowait: "NOWAIT",
      "lock-timeout": "1 s timeout",
      "for-share": "FOR SHARE",
    },
    requestTip: {
      wait: "T2 also reads T1's locked row with FOR UPDATE. It waits until T1 commits, then reads the new value.",
      nowait: "On a locked row, fails at once instead of waiting.",
      "lock-timeout":
        "T2 caps its lock wait at 1 s and sends FOR UPDATE. After the error it sends one more SELECT in the same transaction.",
      "for-share":
        "Both transactions lock the same row with FOR SHARE. An UPDATE has to wait until the other side's shared lock is released.",
    },
    queueTitle: "Job queue and lock scope",
    queue: "jobs queue",
    queues: { "queue-for-update": "FOR UPDATE", "skip-locked": "SKIP LOCKED" },
    queueSpec: "ORDER BY id LIMIT 1",
    queueTip: {
      "queue-for-update": "Two workers take the first job with status = 'queued' using FOR UPDATE.",
      "skip-locked": "Skips rows another transaction has locked and takes the next job.",
    },
    scope: "By owner",
    scopes: { "scope-no-index": "No index", "scope-index": "Index" },
    scopeSpec: "WHERE owner = 'alice'",
    scopeTip:
      "T1 locks alice's row through the owner column; T2 locks bob's row (id = 2) with NOWAIT. InnoDB locks the index records a query scans.",
    related: "See also",
    links: {
      "optimistic-locking": "Optimistic locking",
      deadlock: "Deadlock",
      "lost-update": "Lost update",
    },
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. T1 holds its lock for 1.5 s, then writes and commits. Short gaps are stretched so you can follow them; ms values are as recorded.",
    thumb: {
      wait: "T2 wait",
      balance: "balance",
    },
    story: {
      holds: (session: string, mode: string) => `${session} ${mode}`,
      scanned: (session: string) => `${session} locked by scan`,
    },
  },
} as const satisfies Record<Locale, unknown>;
