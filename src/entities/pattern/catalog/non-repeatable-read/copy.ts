import type { Locale } from "@/shared/i18n/locale";

/** Words on the non-repeatable read scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "반복 불가능한 읽기 시뮬레이션",
    table: "products id = 1",
    committed: "커밋된 price",
    uncommitted: "T2 미커밋",
    noRow: "행 없음",
    wait: "대기",
    observed: (engine: string) => `${engine}에서 관찰`,
    t1Reads: "T1이 읽은 값",
    outcomes: {
      running: "-",
      "non-repeatable": "반복 불가능한 읽기",
      aborted: "직렬화 오류",
      blocked: "쓰기 대기",
      snapshot: "같은 값 다시 읽음",
    },
    outcomeSub: {
      changed: (first: string, second: string) => `T1 첫 읽기 ${first}, 다시 읽기 ${second}`,
      aborted: (code: string) => `T1 두 번째 읽기 ERROR ${code}`,
      blocked: (done: boolean) =>
        done ? "T2 쓰기, T1 COMMIT 뒤 완료" : "T2 쓰기, T1 공유 잠금 대기",
      snapshot: (value: string, committed: string) =>
        `T1 다시 읽기 ${value}, 커밋된 값 ${committed}`,
    },
    modes: {
      update: "SELECT, UPDATE, SELECT",
      delete: "SELECT, DELETE, SELECT",
      "for-share": "FOR SHARE, UPDATE, SELECT",
      "plain-then-for-update": "SELECT, UPDATE, FOR UPDATE",
    },
    thumb: { caption: "T1 읽음" },
  },
  en: {
    title: "Non-repeatable read simulation",
    table: "products id = 1",
    committed: "committed price",
    uncommitted: "T2 uncommitted",
    noRow: "no row",
    wait: "wait",
    observed: (engine: string) => `observed on ${engine}`,
    t1Reads: "T1 read",
    outcomes: {
      running: "-",
      "non-repeatable": "Non-repeatable read",
      aborted: "Serialization error",
      blocked: "Write blocked",
      snapshot: "Same value again",
    },
    outcomeSub: {
      changed: (first: string, second: string) => `T1 read ${first}, then ${second}`,
      aborted: (code: string) => `T1's second read ERROR ${code}`,
      blocked: (done: boolean) =>
        done ? "T2's write finished after T1 COMMIT" : "T2's write waits for T1's shared lock",
      snapshot: (value: string, committed: string) => `T1 re-read ${value}, committed ${committed}`,
    },
    modes: {
      update: "SELECT, UPDATE, SELECT",
      delete: "SELECT, DELETE, SELECT",
      "for-share": "FOR SHARE, UPDATE, SELECT",
      "plain-then-for-update": "SELECT, UPDATE, FOR UPDATE",
    },
    thumb: { caption: "T1 read" },
  },
} as const satisfies Record<Locale, unknown>;
