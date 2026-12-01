import type { Locale } from "@/shared/i18n/locale";

/** Words on the lost update stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "갱신 손실 시뮬레이션",
    table: "counters",
    tableSub: "id = 1",
    uncommitted: (session: string) => `${session} 미커밋`,
    notes: {
      read: (value: number) => `${value} 읽음`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      none: "0행",
      wait: "대기",
      skip: "건너뜀",
    },
    outcome: "결과",
    outcomes: {
      running: "-",
      waiting: "잠금 대기",
      serialization: "직렬화 실패",
      deadlock: "교착 상태",
      conflict: "버전 충돌",
      lost: "갱신 손실",
      both: "둘 다 반영",
    },
    outcomeSub: {
      running: "",
      waiting: (session: string) => `${session} 행 잠금 대기 중`,
      serialization: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "대기 후 " : ""}ERROR ${code}, 재시도`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code} (40001), 재시도`,
      conflict: (session: string) => `${session} 0행 변경, 다시 읽고 재시도`,
      lost: (increments: number, value: number) => `COMMIT ${increments}번, value ${value}`,
      both: (increments: number, value: number) => `COMMIT ${increments}번, value ${value}`,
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
      "PostgreSQL REPEATABLE READ 이상은 스냅샷 뒤에 다른 트랜잭션이 고친 행을 쓰거나 잠그려 하면 40001로 되돌립니다. InnoDB REPEATABLE READ는 이 검사를 하지 않고, SERIALIZABLE은 일반 SELECT를 공유 잠금 읽기로 바꿉니다.",
    writeTitle: "증가 방식",
    fix: "쓰기",
    fixes: {
      plain: "읽고 쓰기",
      atomic: "원자적 UPDATE",
      "for-update": "FOR UPDATE",
      version: "버전 비교",
    },
    fixSpec: {
      plain: "SET value = <읽은 값 + 1>",
      atomic: "SET value = value + 1",
      "for-update": "SELECT … FOR UPDATE",
      version: "WHERE version = <읽은 버전>",
    },
    fixTip: {
      plain: "일반 SELECT로 읽고, 애플리케이션이 계산한 값을 씁니다.",
      atomic: "읽은 값을 쓰지 않고 DB가 현재 값에 1을 더합니다.",
      "for-update": "읽을 때 행을 잠가, 상대는 커밋까지 기다렸다가 새 값을 읽습니다.",
      version:
        "읽은 버전이 그대로일 때만 씁니다. 바뀌었으면 0행이 바뀌고 오류는 나지 않으므로 행 수를 확인합니다.",
    },
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. 두 트랜잭션은 같은 행의 value를 1씩 올립니다.",
    thumb: {
      value: "value",
    },
  },
  en: {
    title: "Lost update simulation",
    table: "counters",
    tableSub: "id = 1",
    uncommitted: (session: string) => `${session} uncommitted`,
    notes: {
      read: (value: number) => `read ${value}`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      none: "0 rows",
      wait: "wait",
      skip: "skipped",
    },
    outcome: "Outcome",
    outcomes: {
      running: "-",
      waiting: "Blocked by lock",
      serialization: "Serialization failure",
      deadlock: "Deadlock",
      conflict: "Version conflict",
      lost: "Lost update",
      both: "Both applied",
    },
    outcomeSub: {
      running: "",
      waiting: (session: string) => `${session} waiting for the row lock`,
      serialization: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "waited, then " : ""}ERROR ${code}, retry`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code} (40001), retry`,
      conflict: (session: string) => `${session} changed 0 rows, reread and retry`,
      lost: (increments: number, value: number) => `${increments} COMMITs, value ${value}`,
      both: (increments: number, value: number) => `${increments} COMMITs, value ${value}`,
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
      "PostgreSQL REPEATABLE READ and above roll back with 40001 when they write or lock a row changed after the snapshot. InnoDB REPEATABLE READ has no such check, and SERIALIZABLE turns a plain SELECT into a shared locking read.",
    writeTitle: "Increment",
    fix: "Write",
    fixes: {
      plain: "Read, then write",
      atomic: "Atomic UPDATE",
      "for-update": "FOR UPDATE",
      version: "Version check",
    },
    fixSpec: {
      plain: "SET value = <read + 1>",
      atomic: "SET value = value + 1",
      "for-update": "SELECT … FOR UPDATE",
      version: "WHERE version = <read>",
    },
    fixTip: {
      plain: "Reads with a plain SELECT and writes the value the application computed.",
      atomic: "Ignores the value read; the database adds 1 to the current value.",
      "for-update":
        "Locks the row on read, so the other side waits for the commit and reads the new value.",
      version:
        "Writes only if the version read is unchanged. Otherwise 0 rows change and no error is raised, so check the row count.",
    },
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. Both transactions add 1 to the same row's value.",
    thumb: {
      value: "value",
    },
  },
} as const satisfies Record<Locale, unknown>;
