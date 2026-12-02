import type { Anomaly } from "@/entities/pattern/catalog/isolation-levels/simulation";
import type { Locale } from "@/shared/i18n/locale";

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
    outcomeSub: {
      error: (session: string, deadlock: boolean, afterWait: boolean) =>
        deadlock
          ? `${session} 교착 상태로 롤백`
          : `${session} ${afterWait ? "대기 후 " : ""}롤백, 재시도`,
      reads: (session: string, values: string) => `${session} 읽기 ${values}`,
      state: (commits: number, state: string) => `COMMIT ${commits}번, ${state}`,
    },
    observed: (version: string) => `${version}에서 관찰`,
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
    outcomeSub: {
      error: (session: string, deadlock: boolean, afterWait: boolean) =>
        deadlock
          ? `${session} rolled back (deadlock)`
          : `${session} ${afterWait ? "waited, then " : ""}rolled back, retry`,
      reads: (session: string, values: string) => `${session} read ${values}`,
      state: (commits: number, state: string) =>
        `${commits} COMMIT${commits === 1 ? "" : "s"}, ${state}`,
    },
    observed: (version: string) => `observed on ${version}`,
  },
} as const satisfies Record<Locale, unknown>;
