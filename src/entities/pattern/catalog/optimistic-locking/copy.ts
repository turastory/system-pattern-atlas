import type { Locale } from "@/shared/i18n/locale";

/** Words on the optimistic locking stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "낙관적 잠금 시뮬레이션",
    writer: (writer: number) => `W${writer + 1}`,
    thumb: { conflicts: "0행", optimistic: "WHERE version = ?", pessimistic: "FOR UPDATE" },
    story: {
      databases: { postgresql: "PostgreSQL", mysql: "MySQL" },
      rows: (affected: number) => `${affected}행`,
      wait: "대기",
      retry: "재시도",
      record: "documents  id = 1",
      version: "version",
      uncommitted: (session: string, version: number) => `${session} version ${version}, 커밋 전`,
      zeroRows: (waitedMs: number, version: number) =>
        waitedMs > 0
          ? `T2 ${waitedMs}ms 대기 뒤 0행, 재시도 뒤 version ${version}`
          : `T2 0행 변경, 재시도 뒤 version ${version}`,
      serialization: (code: string, version: number) =>
        `T2 ERROR ${code}, 재시도 뒤 version ${version}`,
      model: (writers: number, thinkMs: number, spreadMs: number) =>
        `작성자 ${writers}명  작업 ${thinkMs}ms  ${spreadMs >= 1000 ? `${spreadMs / 1000}초` : `${spreadMs}ms`} 안에 도착`,
      conflicts: "충돌",
      gaveUp: (count: number) => `포기 ${count}명`,
      longestWait: "최대 대기",
      progress: (commits: number, writers: number, backingOff: number) =>
        backingOff > 0
          ? `커밋 ${commits}/${writers}, 백오프 중 ${backingOff}명`
          : `커밋 ${commits}/${writers}`,
      modelEnd: (conflicts: number, gaveUp: number) =>
        gaveUp > 0
          ? `이 시뮬레이션에서 충돌 ${conflicts}번, 포기 ${gaveUp}명`
          : `이 시뮬레이션에서 충돌 ${conflicts}번`,
    },
  },
  en: {
    title: "Optimistic locking simulation",
    writer: (writer: number) => `W${writer + 1}`,
    thumb: { conflicts: "0 rows", optimistic: "WHERE version = ?", pessimistic: "FOR UPDATE" },
    story: {
      databases: { postgresql: "PostgreSQL", mysql: "MySQL" },
      rows: (affected: number) => (affected === 1 ? "1 row" : `${affected} rows`),
      wait: "wait",
      retry: "retry",
      record: "documents  id = 1",
      version: "version",
      uncommitted: (session: string, version: number) =>
        `${session} version ${version}, uncommitted`,
      zeroRows: (waitedMs: number, version: number) =>
        waitedMs > 0
          ? `T2 waited ${waitedMs} ms, 0 rows; retry ends at version ${version}`
          : `T2 changed 0 rows; retry ends at version ${version}`,
      serialization: (code: string, version: number) =>
        `T2 ERROR ${code}; retry ends at version ${version}`,
      model: (writers: number, thinkMs: number, spreadMs: number) =>
        `${writers} writers  ${thinkMs} ms work  arriving within ${spreadMs >= 1000 ? `${spreadMs / 1000} s` : `${spreadMs} ms`}`,
      conflicts: "conflicts",
      gaveUp: (count: number) => `${count} gave up`,
      longestWait: "longest wait",
      progress: (commits: number, writers: number, backingOff: number) =>
        backingOff > 0
          ? `${commits}/${writers} committed, ${backingOff} backing off`
          : `${commits}/${writers} committed`,
      modelEnd: (conflicts: number, gaveUp: number) =>
        gaveUp > 0
          ? `${conflicts} conflicts, ${gaveUp} gave up in this simulation`
          : `${conflicts} conflicts in this simulation`,
    },
  },
} as const satisfies Record<Locale, unknown>;
