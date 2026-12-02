import type { Locale } from "@/shared/i18n/locale";

/** Words on the pessimistic locking stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "비관적 잠금 시뮬레이션",
    notes: {
      none: "0행",
      wait: "대기",
      skip: "건너뜀",
    },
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
    waiter: (session: string) => `${session} 대기`,
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    thumb: {
      wait: "T2 대기",
    },
    story: {
      holds: (session: string, mode: string) => `${session} ${mode}`,
      scanned: (session: string) => `${session} 훑어서 잠금`,
    },
  },
  en: {
    title: "Pessimistic locking simulation",
    notes: {
      none: "0 rows",
      wait: "wait",
      skip: "skipped",
    },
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
    waiter: (session: string) => `${session} waits`,
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    thumb: {
      wait: "T2 wait",
    },
    story: {
      holds: (session: string, mode: string) => `${session} ${mode}`,
      scanned: (session: string) => `${session} locked by scan`,
    },
  },
} as const satisfies Record<Locale, unknown>;
