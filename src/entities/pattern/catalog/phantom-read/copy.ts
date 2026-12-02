import type { Locale } from "@/shared/i18n/locale";

/** Words on the phantom read stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "팬텀 리드 시뮬레이션",
    table: "orders",
    range: "created_at 12-01",
    gapLock: "next-key lock",
    rows: (count: number) => `${count}행`,
    wait: "대기",
    outcomes: {
      running: "-",
      phantom: "팬텀",
      blocked: "INSERT 대기",
      hidden: "스냅샷이 가림",
    },
    outcomeSub: {
      read: (first: string, later: string) => `SELECT ${first}, 다시 읽기 ${later}`,
      update: (read: number, changed: number) => `SELECT ${read}행, UPDATE ${changed}행`,
      blocked: (done: boolean) =>
        done ? "T2 INSERT, T1 COMMIT 뒤 완료" : "T2 INSERT, T1 잠금 대기",
      hidden: (ids: string) => `주문 4 커밋됨, T1 결과 ${ids}`,
    },
    observed: (version: string) => `${version}에서 관찰`,
    modes: {
      plain: "SELECT, SELECT",
      "plain-then-for-update": "SELECT, FOR UPDATE",
      "for-update": "FOR UPDATE, FOR UPDATE",
      update: "SELECT, UPDATE",
    },
    thumb: {
      caption: "T1 결과",
    },
  },
  en: {
    title: "Phantom read simulation",
    table: "orders",
    range: "created_at 12-01",
    gapLock: "next-key lock",
    rows: (count: number) => `${count} ${count === 1 ? "row" : "rows"}`,
    wait: "wait",
    outcomes: {
      running: "-",
      phantom: "Phantom",
      blocked: "INSERT blocked",
      hidden: "Hidden by snapshot",
    },
    outcomeSub: {
      read: (first: string, later: string) => `SELECT ${first}, re-read ${later}`,
      update: (read: number, changed: number) => `SELECT ${read} rows, UPDATE ${changed} rows`,
      blocked: (done: boolean) =>
        done ? "T2 INSERT finished after T1 COMMIT" : "T2 INSERT waits for T1's lock",
      hidden: (ids: string) => `order 4 committed, T1 got ${ids}`,
    },
    observed: (version: string) => `observed on ${version}`,
    modes: {
      plain: "SELECT, SELECT",
      "plain-then-for-update": "SELECT, FOR UPDATE",
      "for-update": "FOR UPDATE, FOR UPDATE",
      update: "SELECT, UPDATE",
    },
    thumb: {
      caption: "T1 got",
    },
  },
} as const satisfies Record<Locale, unknown>;
