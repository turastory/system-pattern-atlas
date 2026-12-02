import type { Locale } from "@/shared/i18n/locale";

/** Words on the snapshot isolation stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "스냅샷 격리 시뮬레이션",
    notes: {
      read: (value: string) => `${value} 읽음`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      wait: "대기",
      skip: "건너뜀",
    },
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
    thumb: {
      error: "T2",
    },
  },
  en: {
    title: "Snapshot isolation simulation",
    notes: {
      read: (value: string) => `read ${value}`,
      set: (value: number) => `= ${value}`,
      add: "+ 1",
      wait: "wait",
      skip: "skipped",
    },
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
    thumb: {
      error: "T2",
    },
  },
} as const satisfies Record<Locale, unknown>;
