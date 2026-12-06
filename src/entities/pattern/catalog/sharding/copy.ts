import type { Locale } from "@/shared/i18n/locale";

/** Words on the sharding scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "샤딩 실행 기록",
    header: {
      range: "id 범위로 4개 샤드, 20만 행 뒤 새 사용자 2만 명",
      hash: "id나 tenant를 해시해 4개 샤드에 쓰기",
      scatter: "4개 샤드에서 조회, 클라이언트 시간 중앙값",
      slow: "샤드 2가 쿼리마다 20ms 늦을 때",
      reshard: "샤드 4개에서 5개로, 옮긴 행(20만 행 중)",
      logical: "논리 샤드 64개를 DB 4대에서 5대로",
    },
    shard: (i: number) => `샤드 ${i}`,
    db: (i: number) => `DB ${i}`,
    plusRows: (n: string) => `+${n}`,
    newUsers: "새 사용자 2만, id 해시",
    orders: "주문 4만, tenant 해시",
    mean: "평균",
    maxOverMean: (x: string) => `최대 평균의 ${x}배`,
    queries: {
      "by-id": "id로 한 명",
      "by-email": "email로 한 명",
      "tenant-newest": "tenant 최신 20건",
      "all-newest": "전체 최신 20건",
    },
    fetched: (fetched: number, kept: number) =>
      fetched === kept ? `${fetched}행` : `${fetched}행 받아 ${kept}행`,
    ms: (ms: string) => `${ms}ms`,
    medianP95: (median: string, p95: string) => `중앙 ${median}, p95 ${p95}ms`,
    reshard: { modulo: "hash mod N", ring: "해시 링, 점 100개", logical: "논리 샤드 64개" },
    movedRowsMs: (rows: string, ms: string) => `${rows}행, ${ms}ms`,
    ideal: "1/5",
    logicalMoved: (shards: number, rows: string) => `논리 샤드 ${shards}개, ${rows}행 이동`,
    thumb: { shards: "샤드" },
  },
  en: {
    title: "Sharding runs",
    header: {
      range: "Four shards by id range, then 20,000 new users",
      hash: "Writes to four shards by hash of id or tenant",
      scatter: "Queries over four shards, median client time",
      slow: "With shard 2 20 ms late on every query",
      reshard: "Four shards to five, rows moved (of 200,000)",
      logical: "64 logical shards, four databases to five",
    },
    shard: (i: number) => `shard ${i}`,
    db: (i: number) => `DB ${i}`,
    plusRows: (n: string) => `+${n}`,
    newUsers: "20,000 new users, hash of id",
    orders: "40,000 orders, hash of tenant",
    mean: "mean",
    maxOverMean: (x: string) => `max ${x}x the mean`,
    queries: {
      "by-id": "one user by id",
      "by-email": "one user by email",
      "tenant-newest": "tenant's newest 20",
      "all-newest": "newest 20 of all",
    },
    fetched: (fetched: number, kept: number) =>
      fetched === kept
        ? `${fetched} ${fetched === 1 ? "row" : "rows"}`
        : `${fetched} rows for ${kept}`,
    ms: (ms: string) => `${ms} ms`,
    medianP95: (median: string, p95: string) => `median ${median}, p95 ${p95} ms`,
    reshard: { modulo: "hash mod N", ring: "hash ring, 100 points", logical: "64 logical shards" },
    movedRowsMs: (rows: string, ms: string) => `${rows} rows, ${ms} ms`,
    ideal: "1/5",
    logicalMoved: (shards: number, rows: string) => `${shards} logical shards, ${rows} rows moved`,
    thumb: { shards: "shards" },
  },
} as const satisfies Record<Locale, unknown>;
