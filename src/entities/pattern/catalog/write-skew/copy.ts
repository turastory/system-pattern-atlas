import type { Locale } from "@/shared/i18n/locale";

/** Words on the write skew stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "쓰기 스큐 시뮬레이션",
    table: { doctors: "doctors", booking: "bookings", "booking-empty": "bookings" },
    rule: { doctors: "on_call ≥ 1", booking: "12:00 예약 ≤ 1", "booking-empty": "12:00 예약 ≤ 1" },
    gap: "gap lock",
    rows: (count: number) => `${count}행`,
    wait: "대기",
    skip: "건너뜀",
    outcomes: {
      running: "-",
      broken: "규칙 깨짐",
      serialization: "직렬화 실패",
      deadlock: "교착 상태",
      blocked: "잠금 대기",
      held: "규칙 유지",
    },
    outcomeSub: {
      broken: "T1, T2 모두 COMMIT",
      serialization: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "대기 후 " : ""}ERROR ${code}`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code}, SQLSTATE 40001`,
      blocked: (session: string, done: boolean) =>
        done ? `${session} 대기 후 다시 읽고 물러남` : `${session} 잠금 대기 중`,
    },
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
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
    rule: {
      doctors: "on_call ≥ 1",
      booking: "12:00 bookings ≤ 1",
      "booking-empty": "12:00 bookings ≤ 1",
    },
    gap: "gap lock",
    rows: (count: number) => `${count} ${count === 1 ? "row" : "rows"}`,
    wait: "wait",
    skip: "skipped",
    outcomes: {
      running: "-",
      broken: "Rule broken",
      serialization: "Serialization failure",
      deadlock: "Deadlock",
      blocked: "Blocked by lock",
      held: "Rule held",
    },
    outcomeSub: {
      broken: "T1 and T2 both COMMIT",
      serialization: (session: string, code: string, afterWait: boolean) =>
        `${session} ${afterWait ? "waited, then " : ""}ERROR ${code}`,
      deadlock: (session: string, code: string) => `${session} ERROR ${code}, SQLSTATE 40001`,
      blocked: (session: string, done: boolean) =>
        done ? `${session} waited, read again, backed off` : `${session} waiting for a lock`,
    },
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    thumb: {
      onCall: "on call",
    },
    story: {
      booked: "12:00 bookings",
      forUpdate: "FOR UPDATE",
    },
  },
} as const satisfies Record<Locale, unknown>;
