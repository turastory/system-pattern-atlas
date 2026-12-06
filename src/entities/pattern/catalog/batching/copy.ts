import type { LoadId } from "@/entities/pattern/catalog/batching/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the batching scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "배칭 실행 기록",
    loadHeader: "PostgreSQL 17에 5000행 넣기",
    load: {
      rowAutocommit: "행마다 INSERT",
      rowTx: "BEGIN 안에서 행마다",
      multi: "INSERT 100행씩",
      copy: "COPY 한 번",
    } satisfies Record<LoadId, string>,
    loadDetail: (statements: number, commits: number) => `문장 ${statements}, 커밋 ${commits}`,
    header: {
      nPlusOne: "id 100개 조회, 왕복 약 4ms",
      window: "1ms마다 조회 1000개, 처음 60ms",
    },
    lanes: {
      nPlusOne: ["조회마다 쿼리", "Batcher"],
      window: ["배칭 없음", "maxWaitMs 2", "maxWaitMs 10"],
    },
    queries: (count: number) => `쿼리 ${count}`,
    p50: (value: string, unit: string) => `p50 ${value}${unit}`,
    unit: { s: "초", ms: "ms" },
  },
  en: {
    title: "Batching runs",
    loadHeader: "5000 rows into PostgreSQL 17",
    load: {
      rowAutocommit: "INSERT per row",
      rowTx: "per row in BEGIN",
      multi: "INSERT 100 rows",
      copy: "one COPY",
    } satisfies Record<LoadId, string>,
    loadDetail: (statements: number, commits: number) =>
      `${statements} statement${statements === 1 ? "" : "s"}, ${commits} commit${commits === 1 ? "" : "s"}`,
    header: {
      nPlusOne: "100 loads by id, round trip about 4 ms",
      window: "1000 loads one per ms, first 60 ms",
    },
    lanes: {
      nPlusOne: ["query per load", "Batcher"],
      window: ["no batching", "maxWaitMs 2", "maxWaitMs 10"],
    },
    queries: (count: number) => `${count} queries`,
    p50: (value: string, unit: string) => `p50 ${value}${unit}`,
    unit: { s: " s", ms: " ms" },
  },
} as const satisfies Record<Locale, unknown>;
