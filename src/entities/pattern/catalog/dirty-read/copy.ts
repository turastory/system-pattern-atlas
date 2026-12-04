import type { Locale } from "@/shared/i18n/locale";

/** Words on the dirty read scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "더티 리드 시뮬레이션",
    table: "products id = 1",
    committed: "커밋된 stock",
    uncommitted: "T1 미커밋",
    wait: "대기",
    observed: (engine: string) => `${engine}에서 관찰`,
    t2Read: "T2가 읽은 값",
    outcomes: {
      running: "-",
      dirty: "더티 리드",
      blocked: "읽기 대기",
      "committed-only": "커밋된 값만 읽음",
    },
    outcomeSub: {
      dirty: (value: string, committed: string) =>
        `T2가 ${value}을 읽을 때 커밋된 값은 ${committed}`,
      blocked: (done: boolean) =>
        done ? "T2 SELECT, T1이 끝난 뒤 완료" : "T2 SELECT, T1 잠금 대기",
      committed: (value: string) => `T1이 열려 있는 동안 T2는 ${value}을 읽음`,
    },
    modes: { rollback: "T1 ROLLBACK", commit: "T1 COMMIT" },
    thumb: { caption: "T2 읽음" },
  },
  en: {
    title: "Dirty read simulation",
    table: "products id = 1",
    committed: "committed stock",
    uncommitted: "T1 uncommitted",
    wait: "wait",
    observed: (engine: string) => `observed on ${engine}`,
    t2Read: "T2 read",
    outcomes: {
      running: "-",
      dirty: "Dirty read",
      blocked: "Read blocked",
      "committed-only": "Committed data only",
    },
    outcomeSub: {
      dirty: (value: string, committed: string) =>
        `T2 read ${value} while ${committed} was committed`,
      blocked: (done: boolean) =>
        done ? "T2 SELECT finished after T1 ended" : "T2 SELECT waits for T1's lock",
      committed: (value: string) => `T2 read ${value} while T1 was open`,
    },
    modes: { rollback: "T1 ROLLBACK", commit: "T1 COMMIT" },
    thumb: { caption: "T2 read" },
  },
} as const satisfies Record<Locale, unknown>;
