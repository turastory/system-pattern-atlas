import type { Locale } from "@/shared/i18n/locale";

/** Words on the gap lock stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "갭 잠금 시뮬레이션",
    wait: "대기",
    waiting: "WAITING",
    supremum: "supremum",
    columns: { idx_room: "room", PRIMARY: "id" },
    outcome: "결과",
    outcomes: {
      running: "-",
      blocked: "INSERT 대기",
      deadlock: "교착 상태",
      duplicate: "중복 예약",
      free: "대기 없음",
    },
    outcomeSub: {
      blocked: (rooms: string, holder: string, done: boolean) =>
        done ? `room ${rooms}, ${holder} COMMIT 뒤 완료` : `room ${rooms}, ${holder} 잠금 대기`,
      deadlock: (session: string, code: string, sqlstate: string) =>
        `${session} ERROR ${code} (${sqlstate})`,
      duplicate: (room: number) => `room ${room} 두 번 커밋`,
      free: (count: number) => `INSERT ${count}건 모두 바로 실행`,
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
      "InnoDB는 REPEATABLE READ의 잠금 읽기에서 인덱스 레코드 사이 갭을 잠급니다. READ COMMITTED는 외래 키와 중복 키 검사 말고는 갭을 잠그지 않습니다. PostgreSQL에는 갭 잠금이 없습니다.",
    scenarioTitle: "T1 잠금",
    scenario: "시나리오",
    scenarios: {
      "missing-key": "room=25 (없는 키)",
      "check-then-insert": "확인 후 INSERT",
      "insert-intention": "INSERT 22, 27",
      "pk-equal": "id=2 (PRIMARY)",
      "index-equal": "room=20",
      "no-index": "guest='b' (인덱스 없음)",
    },
    scenarioTip: {
      "missing-key": "T1이 없는 room 25를 FOR UPDATE로 확인하고, T2가 room 15, 35, 25를 넣습니다.",
      "check-then-insert":
        "T1과 T2가 room 25를 FOR UPDATE로 확인하고 둘 다 room 25를 넣습니다. 확인 결과는 둘 다 0행입니다.",
      "insert-intention": "잠금 읽기 없이 T1이 room 22, T2가 room 27을 같은 갭에 넣습니다.",
      "pk-equal": "T1이 기본 키 id 2를 FOR UPDATE로 잠그고, T2가 room 15, T3가 room 25를 넣습니다.",
      "index-equal":
        "T1이 고유하지 않은 인덱스 idx_room으로 room 20을 잠그고, T2가 room 15, T3가 room 25를 넣습니다.",
      "no-index":
        "T1이 인덱스 없는 guest 열로 'b'를 잠그고, T2가 room 15, T3가 room 25를 넣습니다.",
    },
    scenarioUnrecorded: "이 제품과 격리 수준에서 기록한 시나리오만 고를 수 있습니다.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. 잠금은 단계마다 performance_schema.data_locks에서 읽은 LOCK_MODE와 LOCK_DATA입니다. bookings에는 room 10, 20, 30(id 1, 2, 3)이 있고 room에 idx_room 인덱스가 있습니다.",
    related: "관련 항목",
    links: { "phantom-read": "팬텀 리드", deadlock: "교착 상태" },
    thumb: {
      gap: "X,GAP",
    },
  },
  en: {
    title: "Gap lock simulation",
    wait: "wait",
    waiting: "WAITING",
    supremum: "supremum",
    columns: { idx_room: "room", PRIMARY: "id" },
    outcome: "Outcome",
    outcomes: {
      running: "-",
      blocked: "INSERT waits",
      deadlock: "Deadlock",
      duplicate: "Double booking",
      free: "No wait",
    },
    outcomeSub: {
      blocked: (rooms: string, holder: string, done: boolean) =>
        done
          ? `room ${rooms} finished after ${holder} COMMIT`
          : `room ${rooms} waits for ${holder}`,
      deadlock: (session: string, code: string, sqlstate: string) =>
        `${session} ERROR ${code} (${sqlstate})`,
      duplicate: (room: number) => `room ${room} committed twice`,
      free: (count: number) => `all ${count} INSERTs ran at once`,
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
      "At REPEATABLE READ, InnoDB locking reads lock the gaps between index records. READ COMMITTED locks gaps only for foreign-key and duplicate-key checks. PostgreSQL has no gap locks.",
    scenarioTitle: "T1 locks",
    scenario: "Scenario",
    scenarios: {
      "missing-key": "room=25 (missing)",
      "check-then-insert": "check, then INSERT",
      "insert-intention": "INSERT 22, 27",
      "pk-equal": "id=2 (PRIMARY)",
      "index-equal": "room=20",
      "no-index": "guest='b' (no index)",
    },
    scenarioTip: {
      "missing-key":
        "T1 checks the missing room 25 with FOR UPDATE; T2 inserts rooms 15, 35 and 25.",
      "check-then-insert":
        "T1 and T2 both check room 25 with FOR UPDATE, both get 0 rows, and both insert room 25.",
      "insert-intention": "No locking read: T1 inserts room 22 and T2 room 27 into the same gap.",
      "pk-equal": "T1 locks primary key id 2 with FOR UPDATE; T2 inserts room 15, T3 room 25.",
      "index-equal":
        "T1 locks room 20 through the non-unique index idx_room; T2 inserts room 15, T3 room 25.",
      "no-index": "T1 locks guest 'b', a column with no index; T2 inserts room 15, T3 room 25.",
    },
    scenarioUnrecorded: "Only the scenarios recorded for this product and level are listed.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. The locks are LOCK_MODE and LOCK_DATA read from performance_schema.data_locks after each step. bookings holds rooms 10, 20 and 30 (ids 1, 2, 3), with the index idx_room on room.",
    related: "Related",
    links: { "phantom-read": "Phantom read", deadlock: "Deadlock" },
    thumb: {
      gap: "X,GAP",
    },
  },
} as const satisfies Record<Locale, unknown>;
