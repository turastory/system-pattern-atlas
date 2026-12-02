import type { Locale } from "@/shared/i18n/locale";

/** Words on the lost update stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "갱신 손실 시뮬레이션",
    table: "counters",
    tableSub: "id = 1",
    notes: {
      read: (value: number) => `${value} 읽음`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      none: "0행",
      wait: "대기",
      skip: "건너뜀",
    },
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
    thumb: {
      value: "value",
    },
  },
  en: {
    title: "Lost update simulation",
    table: "counters",
    tableSub: "id = 1",
    notes: {
      read: (value: number) => `read ${value}`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      none: "0 rows",
      wait: "wait",
      skip: "skipped",
    },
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
    thumb: {
      value: "value",
    },
  },
} as const satisfies Record<Locale, unknown>;
