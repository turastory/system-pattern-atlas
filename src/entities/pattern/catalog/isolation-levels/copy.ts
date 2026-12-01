import type { Anomaly } from "@/entities/pattern/catalog/isolation-levels/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Entries that explain an anomaly; the stage links them instead of explaining it again. */
export const ANOMALY_ENTRY: Partial<Record<Anomaly, string>> = {
  phantom: "phantom-read",
  "phantom-locking-read": "phantom-read",
  "lost-update": "lost-update",
  "write-skew": "write-skew",
};

/** Words on the isolation levels stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "격리 수준 시뮬레이션",
    anomalies: {
      "dirty-write": "더티 쓰기",
      "dirty-read": "더티 리드",
      "non-repeatable-read": "반복 불가 읽기",
      phantom: "팬텀",
      "phantom-locking-read": "팬텀 잠금 읽기",
      "read-skew": "읽기 스큐",
      "lost-update": "갱신 손실",
      "write-skew": "쓰기 스큐",
    } satisfies Record<Anomaly, string>,
    /** Matrix column heads on the wide stage, one or two lines. */
    anomalyLines: {
      "dirty-write": ["더티 쓰기"],
      "dirty-read": ["더티 리드"],
      "non-repeatable-read": ["반복 불가", "읽기"],
      phantom: ["팬텀"],
      "phantom-locking-read": ["팬텀", "잠금 읽기"],
      "read-skew": ["읽기 스큐"],
      "lost-update": ["갱신 손실"],
      "write-skew": ["쓰기 스큐"],
    } satisfies Record<Anomaly, readonly string[]>,
    history: {
      "dirty-write": "T1과 T2가 커밋 전에 같은 행을 씁니다.",
      "dirty-read": "T1이 쓰고 커밋 전에 T2가 읽은 뒤, T1이 롤백합니다.",
      "non-repeatable-read": "T1이 읽고, T2가 고쳐 커밋한 뒤, T1이 다시 읽습니다.",
      phantom: "T1이 조건으로 읽고, T2가 맞는 행을 넣어 커밋한 뒤, T1이 다시 읽습니다.",
      "phantom-locking-read": "팬텀과 같고, T1이 다시 읽을 때 SELECT ... FOR SHARE를 씁니다.",
      "read-skew": "T1이 x를 읽고, T2가 x와 y를 함께 고쳐 커밋한 뒤, T1이 y를 읽습니다.",
      "lost-update": "둘 다 x를 읽고, 읽은 값 + 1을 씁니다.",
      "write-skew": "둘 다 당직 인원을 읽고, 각자 다른 의사를 당직에서 뺍니다.",
    } satisfies Record<Anomaly, string>,
    notes: {
      rows: (count: string) => `${count}행`,
      insert: "+1행",
      wait: "대기",
      skip: "건너뜀",
    },
    outcomes: {
      running: "-",
      waiting: "잠금 대기",
      anomaly: "발생",
      hidden: "막음",
      waited: "대기로 막음",
    },
    /** Matrix cell words; an error shows its code instead. */
    cells: { anomaly: "발생", hidden: "막음", waited: "대기" },
    outcomeSub: {
      waiting: (session: string) => `${session} 잠금 대기 중`,
      error: (session: string, deadlock: boolean, afterWait: boolean) =>
        deadlock
          ? `${session} 교착 상태로 롤백`
          : `${session} ${afterWait ? "대기 후 " : ""}롤백, 재시도`,
      reads: (session: string, values: string) => `${session} 읽기 ${values}`,
      state: (commits: number, state: string) => `COMMIT ${commits}번, ${state}`,
    },
    observed: (version: string) => `${version}에서 관찰`,
    observedOn: "관찰한 서버",
    ansi: "ANSI가 허용하는 칸, 제품은 더 막아도 됨",
    status: {
      step: (step: number, total: number) => `${step}/${total}단계`,
    },
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    transactionTitle: "트랜잭션",
    isolation: "격리 수준",
    isolationTip:
      "ANSI SQL-92는 수준마다 일어나면 안 되는 현상만 정합니다. 제품은 더 막아도 됩니다. 기본값은 PostgreSQL이 READ COMMITTED, InnoDB가 REPEATABLE READ입니다.",
    anomalyTitle: "이상 현상",
    anomaly: "이력",
    /** Headwords of the linked entries. */
    entries: {
      "phantom-read": "팬텀 리드",
      "lost-update": "갱신 손실",
      "write-skew": "쓰기 스큐",
    } as Record<string, string>,
    entryLink: (name: string) => `${name} 항목 보기`,
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. 표의 칸을 누르면 그 실행을 재생합니다.",
  },
  en: {
    title: "Isolation levels simulation",
    anomalies: {
      "dirty-write": "Dirty write",
      "dirty-read": "Dirty read",
      "non-repeatable-read": "Non-repeatable read",
      phantom: "Phantom",
      "phantom-locking-read": "Phantom, FOR SHARE",
      "read-skew": "Read skew",
      "lost-update": "Lost update",
      "write-skew": "Write skew",
    } satisfies Record<Anomaly, string>,
    anomalyLines: {
      "dirty-write": ["Dirty", "write"],
      "dirty-read": ["Dirty", "read"],
      "non-repeatable-read": ["Non-repeat-", "able read"],
      phantom: ["Phantom"],
      "phantom-locking-read": ["Phantom,", "FOR SHARE"],
      "read-skew": ["Read", "skew"],
      "lost-update": ["Lost", "update"],
      "write-skew": ["Write", "skew"],
    } satisfies Record<Anomaly, readonly string[]>,
    history: {
      "dirty-write": "T1 and T2 write the same row before either commits.",
      "dirty-read": "T1 writes, T2 reads before T1 commits, then T1 rolls back.",
      "non-repeatable-read": "T1 reads, T2 changes the row and commits, T1 reads again.",
      phantom: "T1 reads by a condition, T2 inserts a matching row and commits, T1 reads again.",
      "phantom-locking-read": "Like the phantom, but T1 reads again with SELECT ... FOR SHARE.",
      "read-skew": "T1 reads x, T2 changes x and y together and commits, T1 reads y.",
      "lost-update": "Both read x and write the value read + 1.",
      "write-skew": "Both count the doctors on call, then each takes a different doctor off.",
    } satisfies Record<Anomaly, string>,
    notes: {
      rows: (count: string) => `${count} rows`,
      insert: "+1 row",
      wait: "wait",
      skip: "skipped",
    },
    outcomes: {
      running: "-",
      waiting: "Lock wait",
      anomaly: "Occurs",
      hidden: "Prevented",
      waited: "Prevented by waiting",
    },
    cells: { anomaly: "yes", hidden: "no", waited: "wait" },
    outcomeSub: {
      waiting: (session: string) => `${session} waiting for a lock`,
      error: (session: string, deadlock: boolean, afterWait: boolean) =>
        deadlock
          ? `${session} rolled back (deadlock)`
          : `${session} ${afterWait ? "waited, then " : ""}rolled back, retry`,
      reads: (session: string, values: string) => `${session} read ${values}`,
      state: (commits: number, state: string) =>
        `${commits} COMMIT${commits === 1 ? "" : "s"}, ${state}`,
    },
    observed: (version: string) => `observed on ${version}`,
    observedOn: "observed on",
    ansi: "ANSI allows it here; an engine may prevent more",
    status: {
      step: (step: number, total: number) => `step ${step}/${total}`,
    },
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    transactionTitle: "Transactions",
    isolation: "Isolation level",
    isolationTip:
      "ANSI SQL-92 only names what must not happen at each level; an engine may prevent more. The default is READ COMMITTED on PostgreSQL and REPEATABLE READ on InnoDB.",
    anomalyTitle: "Anomaly",
    anomaly: "History",
    entries: {
      "phantom-read": "Phantom Read",
      "lost-update": "Lost Update",
      "write-skew": "Write Skew",
    } as Record<string, string>,
    entryLink: (name: string) => `Read the ${name} entry`,
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. Click a cell of the table to replay that run.",
  },
} as const satisfies Record<Locale, unknown>;
