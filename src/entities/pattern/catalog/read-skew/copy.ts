import type { Locale } from "@/shared/i18n/locale";

/** Words on the read skew scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "읽기 스큐 시뮬레이션",
    observed: (engine: string) => `${engine}에서 관찰`,
    table: "accounts",
    sum: "T1이 본 합계",
    notes: { wait: "대기", skip: "건너뜀" },
    outcomes: {
      running: "",
      waiting: (session: string) => `${session} 잠금 대기 중`,
      error: (session: string, code: string) =>
        `${session} ERROR ${code}, 두 번째 읽기 전에 되돌려짐`,
      skew: (sum: number) => `읽기 스큐: T1이 합계 ${sum}을 봄`,
      consistent: (sum: number) => `T1이 합계 ${sum}을 봄`,
    },
  },
  en: {
    title: "Read skew simulation",
    observed: (engine: string) => `Observed on ${engine}`,
    table: "accounts",
    sum: "T1's sum",
    notes: { wait: "wait", skip: "skipped" },
    outcomes: {
      running: "",
      waiting: (session: string) => `${session} waiting for a lock`,
      error: (session: string, code: string) =>
        `${session} ERROR ${code}, rolled back before its second read`,
      skew: (sum: number) => `Read skew: T1 saw a sum of ${sum}`,
      consistent: (sum: number) => `T1 saw a sum of ${sum}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
