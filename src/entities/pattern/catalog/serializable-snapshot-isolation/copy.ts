import type { Locale } from "@/shared/i18n/locale";

/** Words on the SSI scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "직렬화 가능 스냅샷 격리 시뮬레이션",
    observed: (engine: string) => `${engine}에서 관찰`,
    tables: { doctors: "doctors", accounts: "accounts" },
    onCall: "shift 1 당직",
    report: "T3 출력",
    notes: {
      rows: (count: string) => `${count}명`,
      wait: "대기",
      skip: "건너뜀",
      deferrable: "DEFERRABLE",
    },
    outcomes: {
      running: "",
      waiting: (session: string) => `${session} 안전한 스냅샷 대기 중`,
      error: (session: string, code: string) => `${session} ERROR ${code}, 재시도 필요`,
      retried: (session: string, retry: string) =>
        `${session} ERROR 40001, ${retry}가 다시 읽고 물러남`,
      anomaly: {
        doctors: "쓰기 스큐: T1, T2 모두 커밋",
        accounts: (printed: string, state: string) =>
          `읽기 전용 이상: T3 ${printed} 출력, 최종 ${state}`,
      },
      waited: (printed: string) => `T3 대기 후 ${printed} 읽음, 모두 커밋`,
      committed: "T1, T2 모두 커밋",
    },
  },
  en: {
    title: "Serializable snapshot isolation simulation",
    observed: (engine: string) => `Observed on ${engine}`,
    tables: { doctors: "doctors", accounts: "accounts" },
    onCall: "shift 1 on call",
    report: "T3 printed",
    notes: {
      rows: (count: string) => `${count} on`,
      wait: "wait",
      skip: "skipped",
      deferrable: "DEFERRABLE",
    },
    outcomes: {
      running: "",
      waiting: (session: string) => `${session} waiting for a safe snapshot`,
      error: (session: string, code: string) => `${session} ERROR ${code}, retry needed`,
      retried: (session: string, retry: string) =>
        `${session} ERROR 40001, ${retry} read again and stayed`,
      anomaly: {
        doctors: "Write skew: T1 and T2 both COMMIT",
        accounts: (printed: string, state: string) =>
          `Read-only anomaly: T3 printed ${printed}, final ${state}`,
      },
      waited: (printed: string) => `T3 waited, read ${printed}, all COMMIT`,
      committed: "T1 and T2 both COMMIT",
    },
  },
} as const satisfies Record<Locale, unknown>;
