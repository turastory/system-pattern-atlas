import type { Locale } from "@/shared/i18n/locale";

/** Words on the gap lock stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "갭 잠금 시뮬레이션",
    wait: "대기",
    waiting: "WAITING",
    supremum: "supremum",
    columns: { idx_room: "room", PRIMARY: "id" },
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
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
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
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    thumb: {
      gap: "X,GAP",
    },
  },
} as const satisfies Record<Locale, unknown>;
