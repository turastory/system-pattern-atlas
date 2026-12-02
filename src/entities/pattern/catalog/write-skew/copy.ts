import type { Locale } from "@/shared/i18n/locale";

/** Words on the write skew stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "쓰기 스큐 시뮬레이션",
    table: { doctors: "doctors", booking: "bookings", "booking-empty": "bookings" },
    tableSub: { doctors: "shift 1234", booking: "room 123", "booking-empty": "room 123" },
    rule: { doctors: "on_call ≥ 1", booking: "12:00 예약 ≤ 1", "booking-empty": "12:00 예약 ≤ 1" },
    gap: "gap lock",
    uncommitted: (session: string) => `${session} 미커밋`,
    rows: (count: number) => `${count}행`,
    wait: "대기",
    skip: "건너뜀",
    outcome: "결과",
    outcomes: {
      running: "-",
      broken: "규칙 깨짐",
      serialization: "직렬화 실패",
      deadlock: "교착 상태",
      blocked: "잠금 대기",
      held: "규칙 유지",
    },
    outcomeSub: {
      running: "",
      broken: "T1, T2 모두 COMMIT",
      serialization: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "대기 후 " : ""}ERROR ${code}`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code}, SQLSTATE 40001`,
      blocked: (session: string, done: boolean) =>
        done ? `${session} 대기 후 다시 읽고 물러남` : `${session} 잠금 대기 중`,
      held: "",
    },
    status: {
      step: (step: number, total: number) => `${step}/${total}단계`,
    },
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    transactionTitle: "트랜잭션",
    isolation: "격리 수준",
    lockingRead: "잠금 읽기",
    exampleTitle: "예시",
    scenario: "규칙",
    scenarios: {
      doctors: "당직 의사",
      booking: "회의실 예약",
      "booking-empty": "빈 테이블",
    },
    scenarioTip: {
      doctors:
        "교대마다 당직 의사가 한 명 이상 있어야 합니다. 각자 당직이 2명 이상일 때만 빠집니다.",
      booking:
        "같은 방, 같은 시간대 예약은 하나뿐이어야 합니다. 겹치는 예약이 없을 때만 넣습니다. 10:00-11:00 예약 하나가 이미 있습니다.",
      "booking-empty":
        "회의실 예약과 같은 규칙입니다. 테이블이 비어 있어 FOR UPDATE로 잠글 행이 없습니다.",
    },
    isolationTip:
      "PostgreSQL SERIALIZABLE은 SSI로 읽기/쓰기 의존을 추적해 한쪽을 40001로 되돌립니다. InnoDB SERIALIZABLE은 일반 SELECT를 공유 잠금 읽기로 바꿉니다.",
    lockingTip:
      "근거 행을 잠가 상대가 커밋할 때까지 기다리게 합니다. InnoDB REPEATABLE READ와 SERIALIZABLE은 빈 범위에도 gap lock을 겁니다.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "모든 단계는 실제 서버에서 실행해 기록한 결과를 재생합니다. 오류를 받은 트랜잭션은 처음부터 다시 실행하면 상대의 커밋을 보고 규칙을 지킵니다.",
    thumb: {
      onCall: "당직",
    },
    story: {
      booked: "12:00 예약",
      forUpdate: "FOR UPDATE",
    },
  },
  en: {
    title: "Write skew simulation",
    table: { doctors: "doctors", booking: "bookings", "booking-empty": "bookings" },
    tableSub: { doctors: "shift 1234", booking: "room 123", "booking-empty": "room 123" },
    rule: {
      doctors: "on_call ≥ 1",
      booking: "12:00 bookings ≤ 1",
      "booking-empty": "12:00 bookings ≤ 1",
    },
    gap: "gap lock",
    uncommitted: (session: string) => `${session} uncommitted`,
    rows: (count: number) => `${count} ${count === 1 ? "row" : "rows"}`,
    wait: "wait",
    skip: "skipped",
    outcome: "Outcome",
    outcomes: {
      running: "-",
      broken: "Rule broken",
      serialization: "Serialization failure",
      deadlock: "Deadlock",
      blocked: "Blocked by lock",
      held: "Rule held",
    },
    outcomeSub: {
      running: "",
      broken: "T1 and T2 both COMMIT",
      serialization: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "waited, then " : ""}ERROR ${code}`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code}, SQLSTATE 40001`,
      blocked: (session: string, done: boolean) =>
        done ? `${session} waited, read again, backed off` : `${session} waiting for a lock`,
      held: "",
    },
    status: {
      step: (step: number, total: number) => `step ${step}/${total}`,
    },
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    transactionTitle: "Transactions",
    isolation: "Isolation level",
    lockingRead: "Locking read",
    exampleTitle: "Example",
    scenario: "Rule",
    scenarios: {
      doctors: "On-call doctors",
      booking: "Room booking",
      "booking-empty": "Empty table",
    },
    scenarioTip: {
      doctors:
        "At least one doctor on call per shift. Each doctor leaves only if the read shows two or more on call.",
      booking:
        "One booking per room and time slot. Each inserts only if no overlapping booking exists. One booking for 10:00-11:00 is already there.",
      "booking-empty": "The room booking rule on an empty table. FOR UPDATE has no row to lock.",
    },
    isolationTip:
      "PostgreSQL SERIALIZABLE tracks read/write dependencies (SSI) and rolls one side back with 40001. InnoDB SERIALIZABLE turns a plain SELECT into a shared locking read.",
    lockingTip:
      "Locks the rows the decision rests on, so the other side waits for the commit. InnoDB REPEATABLE READ and SERIALIZABLE also lock empty ranges with gap locks.",
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Every step replays a run recorded on a real server. A transaction that gets an error runs again from the start, sees the other commit and keeps the rule.",
    thumb: {
      onCall: "on call",
    },
    story: {
      booked: "12:00 bookings",
      forUpdate: "FOR UPDATE",
    },
  },
} as const satisfies Record<Locale, unknown>;
