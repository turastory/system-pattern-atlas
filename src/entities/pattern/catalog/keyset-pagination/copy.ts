import type { Locale } from "@/shared/i18n/locale";

/** Words on the keyset-pagination scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "키셋 페이지네이션 실행 기록",
    header: {
      offset: "LIMIT 20 OFFSET n, 읽은 행(로그 눈금)",
      drift: "1페이지를 읽은 뒤 행이 바뀌고 2페이지",
      keyset: "같은 위치의 페이지, OFFSET과 키셋이 읽은 행",
      tiebreak: "50페이지(1,000행)를 넘기며 빠진 행",
      index: "50만 행 뒤 페이지를 키셋으로, 인덱스별 버퍼",
    },
    depth: (depth: string) => `${depth}행 뒤`,
    rowsMs: (rows: string, ms: string) => `${rows}행, ${ms}ms`,
    drift: [
      "OFFSET, 새 행 5개 추가",
      "OFFSET, 1페이지 5행 삭제",
      "키셋, 새 행 5개 추가",
      "키셋, 1페이지 5행 삭제",
    ],
    duplicates: (n: number) => `중복 ${n}`,
    skipped: (n: number) => `누락 ${n}`,
    tiebreak: ["created_at만", "(created_at, id)"],
    indexes: ["인덱스 없음", "(created_at)", "(created_at, id)"],
    buffersMs: (buffers: string, ms: string) => `버퍼 ${buffers}, ${ms}ms`,
    thumb: { offset: "OFFSET", keyset: "키셋" },
  },
  en: {
    title: "Keyset pagination runs",
    header: {
      offset: "LIMIT 20 OFFSET n, rows read (log scale)",
      drift: "Page 1, rows change, then page 2",
      keyset: "The same pages, rows read by OFFSET and by keyset",
      tiebreak: "Rows missed over 50 pages (1,000 rows)",
      index: "Keyset page after 500,000 rows, buffers by index",
    },
    depth: (depth: string) => `after ${depth}`,
    rowsMs: (rows: string, ms: string) => `${rows} rows, ${ms} ms`,
    drift: [
      "OFFSET, 5 new rows",
      "OFFSET, 5 page-1 rows deleted",
      "keyset, 5 new rows",
      "keyset, 5 page-1 rows deleted",
    ],
    duplicates: (n: number) => `${n} duplicated`,
    skipped: (n: number) => `${n} missed`,
    tiebreak: ["created_at alone", "(created_at, id)"],
    indexes: ["no index", "(created_at)", "(created_at, id)"],
    buffersMs: (buffers: string, ms: string) => `${buffers} buffers, ${ms} ms`,
    thumb: { offset: "OFFSET", keyset: "keyset" },
  },
} as const satisfies Record<Locale, unknown>;
