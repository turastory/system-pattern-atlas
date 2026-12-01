import type { Locale } from "@/shared/i18n/locale";

/** Words on the phantom read stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "팬텀 리드 시뮬레이션",
    table: "orders",
    range: "created_at 12-01",
    seenHead: "T1 결과",
    uncommitted: (session: string) => `${session} 미커밋`,
    waits: (session: string) => `${session} 대기`,
    gapLock: "next-key lock",
    rows: (count: number) => `${count}행`,
    wait: "대기",
    outcome: "결과",
    outcomes: {
      running: "-",
      phantom: "팬텀",
      blocked: "INSERT 대기",
      hidden: "스냅샷이 가림",
    },
    outcomeSub: {
      read: (first: string, later: string) => `SELECT ${first}, 다시 읽기 ${later}`,
      update: (read: number, changed: number) => `SELECT ${read}행, UPDATE ${changed}행`,
      blocked: (done: boolean) =>
        done ? "T2 INSERT, T1 COMMIT 뒤 완료" : "T2 INSERT, T1 잠금 대기",
      hidden: (ids: string) => `주문 4 커밋됨, T1 결과 ${ids}`,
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
      "PostgreSQL REPEATABLE READ와 SERIALIZABLE은 첫 문장 때 찍은 스냅샷을 끝까지 봅니다. InnoDB REPEATABLE READ는 일반 SELECT만 스냅샷을 보고, SERIALIZABLE은 일반 SELECT를 FOR SHARE로 바꿉니다.",
    statementsTitle: "T1 문장",
    mode: "3단계, 6단계",
    modes: {
      plain: "SELECT, SELECT",
      "plain-then-for-update": "SELECT, FOR UPDATE",
      "for-update": "FOR UPDATE, FOR UPDATE",
      update: "SELECT, UPDATE",
    },
    modeTip:
      "InnoDB의 잠금 읽기와 UPDATE는 스냅샷이 아니라 최신 커밋된 행을 봅니다. T1이 UPDATE로 고친 행은 이후 T1의 일반 SELECT에도 보입니다. InnoDB REPEATABLE READ의 FOR UPDATE는 next-key lock으로 범위 삽입을 막고, PostgreSQL의 FOR UPDATE는 범위를 잠그지 않습니다.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. 주문 1, 2는 12-01, 주문 3은 12-02이고, T2가 12-01에 주문 4를 넣습니다.",
    thumb: {
      caption: "T1 결과",
    },
  },
  en: {
    title: "Phantom read simulation",
    table: "orders",
    range: "created_at 12-01",
    seenHead: "T1 got",
    uncommitted: (session: string) => `${session} uncommitted`,
    waits: (session: string) => `${session} waits`,
    gapLock: "next-key lock",
    rows: (count: number) => `${count} ${count === 1 ? "row" : "rows"}`,
    wait: "wait",
    outcome: "Outcome",
    outcomes: {
      running: "-",
      phantom: "Phantom",
      blocked: "INSERT blocked",
      hidden: "Hidden by snapshot",
    },
    outcomeSub: {
      read: (first: string, later: string) => `SELECT ${first}, re-read ${later}`,
      update: (read: number, changed: number) => `SELECT ${read} rows, UPDATE ${changed} rows`,
      blocked: (done: boolean) =>
        done ? "T2 INSERT finished after T1 COMMIT" : "T2 INSERT waits for T1's lock",
      hidden: (ids: string) => `order 4 committed, T1 got ${ids}`,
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
      "PostgreSQL REPEATABLE READ and SERIALIZABLE read the snapshot taken at the first statement. InnoDB REPEATABLE READ uses its snapshot for plain SELECTs only, and SERIALIZABLE turns a plain SELECT into FOR SHARE.",
    statementsTitle: "T1 statements",
    mode: "steps 3, 6",
    modes: {
      plain: "SELECT, SELECT",
      "plain-then-for-update": "SELECT, FOR UPDATE",
      "for-update": "FOR UPDATE, FOR UPDATE",
      update: "SELECT, UPDATE",
    },
    modeTip:
      "InnoDB locking reads and UPDATE read the latest committed rows, not the snapshot. Rows T1 changed with UPDATE show up in its later plain SELECTs. InnoDB FOR UPDATE at REPEATABLE READ blocks inserts into the range with next-key locks; PostgreSQL FOR UPDATE does not lock the range.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. Orders 1 and 2 are on 12-01, order 3 on 12-02, and T2 inserts order 4 on 12-01.",
    thumb: {
      caption: "T1 got",
    },
  },
} as const satisfies Record<Locale, unknown>;
