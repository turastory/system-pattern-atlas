import type { Locale } from "@/shared/i18n/locale";

/** Words on the deadlock stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "교착 상태 시뮬레이션",
    wait: "대기",
    rollback: "ROLLBACK",
    holds: "보유",
    waits: "대기",
    cycle: "순환 대기",
    rowsChanged: (rows: number) => `${rows}행 변경`,
    rolledBack: "전체 롤백",
    account: (id: number) => `id ${id}`,
    total: (sum: number) => `합계 ${sum}`,
    outcome: {
      running: "결과",
      waiting: "결과",
      cycle: "결과",
      deadlock: "순환을 깬 시간",
      timeout: "교착 감지 꺼짐",
      queued: "결과",
    },
    values: {
      running: "-",
      waiting: "대기",
      cycle: "순환 대기",
      timeout: "1205",
      queued: "교착 없음",
    },
    sub: {
      waiting: (session: string) => `${session}가 잠금을 기다림`,
      cycle: "서로의 행을 기다림",
      deadlock: (session: string, code: string, sqlstate: string) =>
        code === sqlstate ? `${session} ERROR ${code}` : `${session} ERROR ${code} (${sqlstate})`,
      timeout: (sessions: string) => `${sessions} 문장만 롤백`,
      queued: (session: string) => `${session}가 COMMIT까지 기다림`,
    },
    ends: { deadlock: "교착 오류 뒤 재시도", timeout: "두 문장 1205", queued: "교착 없음" },
    observed: (version: string) => `${version}에서 관찰`,
    strip: "순환을 만든 UPDATE의 응답 시간",
    order: {
      title: (transfers: number) => `이체 ${transfers}건의 재시도`,
      "call-order": "호출 순서",
      "id-order": "id 순서",
      retries: (count: number) => `${count}회`,
    },
    status: {
      step: (step: number, total: number) => `${step}/${total}단계`,
    },
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    detectionTitle: "교착 감지",
    detection: "감지",
    detectionTip:
      "InnoDB는 잠금 대기가 생길 때 바로 순환을 찾고, 넣고 고치고 지운 행이 적은 트랜잭션을 골라 되돌리려 합니다. 끄면 innodb_lock_wait_timeout이 지나야 1205로 풀립니다. 이 기록에서는 2초로 두었습니다.",
    detectionOn: "ON",
    detectionOff: "OFF",
    timeout: "검사 대기",
    timeoutTip:
      "PostgreSQL은 deadlock_timeout만큼 기다린 뒤 순환을 검사하고 한 트랜잭션을 40P01로 중단합니다. 어느 쪽이 중단될지는 예측할 수 없습니다. 이 기록에서는 T2였습니다. 기록은 기본값 1s로만 했습니다.",
    orderTitle: "잠금 순서",
    scenario: "시나리오",
    scenarios: {
      "opposite-order": "반대 순서",
      "heavy-closer": "T2가 4행 변경",
      "same-order": "id 순서",
    },
    scenarioTip: {
      "opposite-order":
        "T1은 계좌 1에서 2로, T2는 2에서 1로 10을 옮깁니다. 각자 첫 UPDATE로 잡은 행을 쥔 채 상대의 행을 기다립니다.",
      "heavy-closer":
        "반대 순서와 같지만 T2의 첫 UPDATE가 계좌 2부터 5까지 4행을 고칩니다. 되돌릴 행이 더 많은 쪽이 순환을 만듭니다.",
      "same-order":
        "두 이체 모두 id가 작은 계좌 1을 먼저 잠급니다. T2는 T1이 COMMIT할 때까지 기다렸다가 진행합니다.",
    },
    scenarioUnrecorded: "감지를 끈 실행은 반대 순서로만 기록했습니다.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. accounts에는 id 1부터 5까지 잔액 100이 있습니다. 잠금은 각 문장이 고친 행에서 읽었고, MySQL에서는 performance_schema.data_locks와 같습니다. 이체 200건 재시도 수는 TypeScript 예제를 MySQL 8.4.13에서 실행한 값입니다.",
    related: "관련 항목",
    links: { retry: "재시도", "pessimistic-locking": "비관적 잠금", "gap-lock": "갭 잠금" },
  },
  en: {
    title: "Deadlock simulation",
    wait: "wait",
    rollback: "ROLLBACK",
    holds: "holds",
    waits: "waits",
    cycle: "wait cycle",
    rowsChanged: (rows: number) => `${rows} ${rows === 1 ? "row" : "rows"} changed`,
    rolledBack: "rolled back",
    account: (id: number) => `id ${id}`,
    total: (sum: number) => `total ${sum}`,
    outcome: {
      running: "Outcome",
      waiting: "Outcome",
      cycle: "Outcome",
      deadlock: "Cycle broken after",
      timeout: "Detection off",
      queued: "Outcome",
    },
    values: {
      running: "-",
      waiting: "Waiting",
      cycle: "Wait cycle",
      timeout: "1205",
      queued: "No deadlock",
    },
    sub: {
      waiting: (session: string) => `${session} waits for a lock`,
      cycle: "each waits for the other's row",
      deadlock: (session: string, code: string, sqlstate: string) =>
        code === sqlstate ? `${session} ERROR ${code}` : `${session} ERROR ${code} (${sqlstate})`,
      timeout: (sessions: string) => `only the statement rolled back: ${sessions}`,
      queued: (session: string) => `${session} waited for COMMIT`,
    },
    ends: {
      deadlock: "deadlock error, then retry",
      timeout: "1205 on both statements",
      queued: "no deadlock",
    },
    observed: (version: string) => `observed on ${version}`,
    strip: "reply time of the UPDATE that closed the cycle",
    order: {
      title: (transfers: number) => `retries in ${transfers} transfers`,
      "call-order": "call order",
      "id-order": "id order",
      retries: (count: number) => `${count}`,
    },
    status: {
      step: (step: number, total: number) => `step ${step}/${total}`,
    },
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    detectionTitle: "Deadlock detection",
    detection: "Detection",
    detectionTip:
      "InnoDB looks for a cycle as soon as a lock wait starts and tries to roll back the transaction that inserted, updated or deleted fewer rows. With detection off, only innodb_lock_wait_timeout ends the wait, with 1205. This run set it to 2 seconds.",
    detectionOn: "ON",
    detectionOff: "OFF",
    timeout: "Check after",
    timeoutTip:
      "PostgreSQL waits deadlock_timeout before it checks for a cycle, then aborts one transaction with 40P01. Which one is not predictable; in this run it was T2. Only the default 1s was recorded.",
    orderTitle: "Lock order",
    scenario: "Scenario",
    scenarios: {
      "opposite-order": "opposite order",
      "heavy-closer": "T2 changes 4 rows",
      "same-order": "id order",
    },
    scenarioTip: {
      "opposite-order":
        "T1 moves 10 from account 1 to 2, T2 from 2 to 1. Each keeps the row its first UPDATE locked and waits for the other's.",
      "heavy-closer":
        "Like the opposite order, but T2's first UPDATE changes 4 rows, accounts 2 to 5. The transaction with more to undo closes the cycle.",
      "same-order":
        "Both transfers lock account 1, the lower id, first. T2 waits until T1 commits, then goes on.",
    },
    scenarioUnrecorded: "Detection off was recorded with the opposite order only.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. accounts holds ids 1 to 5 with a balance of 100. Locks come from the rows each statement changed; on MySQL they match performance_schema.data_locks. The retries in 200 transfers come from running the TypeScript snippet on MySQL 8.4.13.",
    related: "Related",
    links: { retry: "Retry", "pessimistic-locking": "Pessimistic locking", "gap-lock": "Gap lock" },
  },
} as const satisfies Record<Locale, unknown>;
