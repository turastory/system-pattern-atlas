import type { Locale } from "@/shared/i18n/locale";

/** Words on the snapshot isolation stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "스냅샷 격리 시뮬레이션",
    initial: "초기",
    readViews: { transaction: "스냅샷", statement: "최신 커밋", locking: "잠금 읽기" },
    notes: {
      read: (value: string) => `${value} 읽음`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      wait: "대기",
      skip: "건너뜀",
    },
    outcome: "결과",
    outcomes: {
      running: "-",
      waiting: "잠금 대기",
      "first-updater": "먼저 고친 쪽이 이김",
      serialization: "직렬화 실패",
      deadlock: "교착 상태",
      lost: "갱신 손실",
      "non-repeatable": "반복 불가능한 읽기",
      "read-only": "읽기 전용 이상",
      repeatable: "같은 값",
      both: "둘 다 반영",
      "rolled-back": "대기 후 반영",
    },
    outcomeSub: {
      waiting: (session: string) => `${session} 행 잠금 대기 중`,
      firstUpdater: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "대기 후 " : ""}ERROR ${code}, 재시도`,
      serialization: (session: string, code: string) => `${session} ERROR ${code}, 재시도`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code} (40001), 재시도`,
      lost: (state: string) => `T1, T2 모두 COMMIT, ${state}`,
      reads: (reads: readonly string[]) => `T1 ${reads.join(", ")} 읽음`,
      readOnly: (printed: string, state: string) => `T3 ${printed} 출력, 최종 ${state}`,
      both: (state: string) => `T1, T2 모두 COMMIT, ${state}`,
      rolledBack: (state: string) => `T1 ROLLBACK, T2 COMMIT, ${state}`,
    },
    observed: (version: string) => `${version}에서 관찰`,
    status: {
      step: (step: number, total: number) => `${step}/${total}단계`,
    },
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    transactionTitle: "트랜잭션",
    isolation: "격리 수준",
    isolationTip:
      "PostgreSQL REPEATABLE READ와 SERIALIZABLE, InnoDB REPEATABLE READ는 트랜잭션 스냅샷으로 읽습니다. READ COMMITTED는 문장마다 최신 커밋을 읽습니다. InnoDB SERIALIZABLE은 일반 SELECT를 공유 잠금 읽기로 바꿉니다.",
    historyTitle: "실행 순서",
    scenario: "시나리오",
    scenarios: {
      "update-conflict-commit": "같은 행 갱신",
      "update-conflict-rollback": "먼저 고친 쪽 롤백",
      "update-after-commit": "커밋 뒤 갱신",
      "increment-conflict": "v = v + 1",
      "snapshot-start": "스냅샷 시점",
      "read-only-anomaly": "읽기 전용 이상",
    },
    scenarioTip: {
      "update-conflict-commit":
        "둘 다 x를 읽고 읽은 값 + 1을 씁니다. T1이 고친 행을 T2가 고치려 할 때 T1은 아직 커밋 전입니다.",
      "update-conflict-rollback": "같은 순서에서 T1이 커밋 대신 롤백합니다.",
      "update-after-commit": "T1이 이미 커밋한 뒤에 T2가 같은 행을 고칩니다.",
      "increment-conflict": "읽은 값으로 계산하지 않고 DB가 현재 값에 1을 더합니다.",
      "snapshot-start":
        "T1의 BEGIN과 첫 SELECT 사이에 T2가 커밋하고, 첫 SELECT 뒤에 T3가 커밋합니다.",
      "read-only-anomaly":
        "Fekete 등(2004)의 예시입니다. T1은 y에 20을 입금하고, T2는 x에서 10을 출금하며 x + y가 음수가 되면 수수료 1을 더 뺍니다. T3는 두 잔액을 읽기만 합니다.",
    },
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. 행 버전 아래 표시는 그 트랜잭션의 SELECT가 지금 돌려줄 버전입니다.",
    related: "관련 항목",
    links: {
      "isolation-levels": "격리 수준",
      "lost-update": "갱신 손실",
      "write-skew": "쓰기 스큐",
    },
    linkResult: { anomaly: "발생", rejected: (code: string) => code, waited: "대기" },
    linkTitle: (anomaly: string, engine: string, level: string, result: string) =>
      `${anomaly}: ${engine} ${level}에서 ${result} (관찰)`,
    thumb: {
      error: "T2",
    },
  },
  en: {
    title: "Snapshot isolation simulation",
    initial: "initial",
    readViews: { transaction: "snapshot", statement: "latest commit", locking: "locking read" },
    notes: {
      read: (value: string) => `read ${value}`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      wait: "wait",
      skip: "skipped",
    },
    outcome: "Outcome",
    outcomes: {
      running: "-",
      waiting: "Blocked by lock",
      "first-updater": "First updater wins",
      serialization: "Serialization failure",
      deadlock: "Deadlock",
      lost: "Lost update",
      "non-repeatable": "Non-repeatable read",
      "read-only": "Read-only anomaly",
      repeatable: "Same value",
      both: "Both applied",
      "rolled-back": "Applied after wait",
    },
    outcomeSub: {
      waiting: (session: string) => `${session} waiting for the row lock`,
      firstUpdater: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "waited, then " : ""}ERROR ${code}, retry`,
      serialization: (session: string, code: string) => `${session} ERROR ${code}, retry`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code} (40001), retry`,
      lost: (state: string) => `T1 and T2 COMMIT, ${state}`,
      reads: (reads: readonly string[]) => `T1 read ${reads.join(", then ")}`,
      readOnly: (printed: string, state: string) => `T3 printed ${printed}, final ${state}`,
      both: (state: string) => `T1 and T2 COMMIT, ${state}`,
      rolledBack: (state: string) => `T1 ROLLBACK, T2 COMMIT, ${state}`,
    },
    observed: (version: string) => `observed on ${version}`,
    status: {
      step: (step: number, total: number) => `step ${step}/${total}`,
    },
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    transactionTitle: "Transactions",
    isolation: "Isolation level",
    isolationTip:
      "PostgreSQL REPEATABLE READ and SERIALIZABLE and InnoDB REPEATABLE READ read from a transaction snapshot. READ COMMITTED reads the latest commit for each statement. InnoDB SERIALIZABLE turns a plain SELECT into a shared locking read.",
    historyTitle: "History",
    scenario: "Scenario",
    scenarios: {
      "update-conflict-commit": "Same-row update",
      "update-conflict-rollback": "First writer rolls back",
      "update-after-commit": "Update after commit",
      "increment-conflict": "v = v + 1",
      "snapshot-start": "Snapshot start",
      "read-only-anomaly": "Read-only anomaly",
    },
    scenarioTip: {
      "update-conflict-commit":
        "Both read x and write what they read + 1. T2 updates the row while T1's update is not committed yet.",
      "update-conflict-rollback": "The same history, but T1 rolls back instead of committing.",
      "update-after-commit": "T2 updates the row after T1 has already committed.",
      "increment-conflict":
        "The database adds 1 to the current value instead of a value computed from the read.",
      "snapshot-start":
        "T2 commits between T1's BEGIN and its first SELECT; T3 commits after that SELECT.",
      "read-only-anomaly":
        "Example 1.3 of Fekete et al. (2004). T1 deposits 20 into y; T2 withdraws 10 from x and pays a penalty of 1 if x + y would go negative. T3 only reads both balances.",
    },
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. The tags under a row version mark the version each transaction's SELECT would return now.",
    related: "Related",
    links: {
      "isolation-levels": "Isolation levels",
      "lost-update": "Lost update",
      "write-skew": "Write skew",
    },
    linkResult: { anomaly: "occurs", rejected: (code: string) => code, waited: "waits" },
    linkTitle: (anomaly: string, engine: string, level: string, result: string) =>
      `${anomaly}: ${result}, observed on ${engine} ${level}`,
    thumb: {
      error: "T2",
    },
  },
} as const satisfies Record<Locale, unknown>;
