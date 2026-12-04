import type { Locale } from "@/shared/i18n/locale";

/** Words on the two-phase locking scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "2단계 잠금 시뮬레이션",
    policy: {
      early: "이 시뮬레이션에서  쓴 직후 잠금 해제",
      basic: "이 시뮬레이션에서  Basic 2PL",
      strict: "이 시뮬레이션에서  Strict 2PL",
    },
    sum: "T2가 본 x + y",
    waited: (ticks: number) => `T2 대기 ${ticks}틱`,
    step: {
      read: (tx: string, item: string, value: number) =>
        `${tx}  SELECT ${item} = ${value}  (S 잠금)`,
      write: (tx: string, item: string, value: number) =>
        `${tx}  UPDATE ${item} = ${value}  (X 잠금)`,
      work: (tx: string) => `${tx}  다른 작업`,
      commit: (tx: string) => `${tx}  COMMIT`,
      rollback: (tx: string) => `${tx}  ROLLBACK`,
      deadlock: (tx: string) => `${tx}  ERROR 1213 교착 상태, ROLLBACK`,
      cascade: (tx: string) => `${tx}  읽은 값이 되돌려져 함께 ROLLBACK`,
      wait: (tx: string, item: string, holder: string) => `${tx}  ${item} 잠금 대기 (${holder})`,
    },
    outcome: {
      inconsistent: "직렬 순서에 없는 합계",
      cascade: "연쇄 롤백",
      serializable: "직렬 가능",
      deadlock: "교착 상태",
    },
    thumb: { sum: "x + y" },
  },
  en: {
    title: "Two-phase locking simulation",
    policy: {
      early: "In this simulation  release right after each use",
      basic: "In this simulation  Basic 2PL",
      strict: "In this simulation  Strict 2PL",
    },
    sum: "x + y as T2 saw it",
    waited: (ticks: number) => `T2 waited ${ticks} ${ticks === 1 ? "tick" : "ticks"}`,
    step: {
      read: (tx: string, item: string, value: number) =>
        `${tx}  SELECT ${item} = ${value}  (S lock)`,
      write: (tx: string, item: string, value: number) =>
        `${tx}  UPDATE ${item} = ${value}  (X lock)`,
      work: (tx: string) => `${tx}  other work`,
      commit: (tx: string) => `${tx}  COMMIT`,
      rollback: (tx: string) => `${tx}  ROLLBACK`,
      deadlock: (tx: string) => `${tx}  ERROR 1213 deadlock, ROLLBACK`,
      cascade: (tx: string) => `${tx}  read a value that was undone, ROLLBACK`,
      wait: (tx: string, item: string, holder: string) =>
        `${tx}  waits for a lock on ${item} (${holder})`,
    },
    outcome: {
      inconsistent: "Sum no serial order gives",
      cascade: "Cascading abort",
      serializable: "Serializable",
      deadlock: "Deadlock",
    },
    thumb: { sum: "x + y" },
  },
} as const satisfies Record<Locale, unknown>;
