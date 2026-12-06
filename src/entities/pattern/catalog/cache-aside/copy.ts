import type { SceneId } from "@/entities/pattern/catalog/cache-aside/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words shared by the cache run views (also used by the read-through scenes). */
export const VIEW_COPY = {
  ko: {
    lane: { redis: "Redis", pg: "PG", cache: "캐시" } as Record<string, string>,
    span: { wait: "대기" } as Record<string, string>,
    hitRatio: "히트율",
    reads: (n: number) => `${n}회씩`,
    hitP50: (ms: string) => `히트 p50 ${ms}ms`,
    missP50: (ms: string) => `미스 p50 ${ms}ms`,
    dbCalls: (n: number) => `DB 쿼리 ${n}`,
    queries: "DB 쿼리",
    waiting: "대기",
    seconds: (value: string, unit: "s" | "ms") => (unit === "s" ? `${value}초` : `${value}ms`),
    stale: "낡은 값",
  },
  en: {
    lane: { redis: "Redis", pg: "PG", cache: "cache" } as Record<string, string>,
    span: { wait: "wait" } as Record<string, string>,
    hitRatio: "hit ratio",
    reads: (n: number) => `per ${n} reads`,
    hitP50: (ms: string) => `hit p50 ${ms} ms`,
    missP50: (ms: string) => `miss p50 ${ms} ms`,
    dbCalls: (n: number) => `${n} DB queries`,
    queries: "DB queries",
    waiting: "waiting",
    seconds: (value: string, unit: "s" | "ms") => `${value} ${unit}`,
    stale: "stale",
  },
} as const satisfies Record<Locale, unknown>;

export type ViewCopy = (typeof VIEW_COPY)[Locale];

/** Words on the cache-aside scenes and thumbnail. */
export const COPY = {
  ko: {
    title: "캐시 어사이드 실행 기록",
    header: {
      fill: "600회 읽기, 키 200개, 빈 캐시에서 시작",
      ttl: "TTL 2초, W는 DB만 바꿈",
      deleteFirst: "강제 순서: DEL, SET, UPDATE",
      staleSet: "강제 순서: UPDATE, DEL 뒤 R의 SET",
      cold: "빈 키 하나를 50명이 동시에 읽음",
      lease: "강제 순서에 리스를 더함",
    } satisfies Record<SceneId, string>,
    outcome: {
      fill: "채울수록 히트율이 오름",
      ttl: "TTL이 끝날 때까지 1007을 읽음",
      deleteFirst: "지운 자리에 옛 값이 다시 들어감",
      staleSet: "DB보다 늦은 SET이 옛 값을 남김",
      cold: "미스마다 DB 쿼리 하나",
      lease: "R1의 늦은 SET은 거절, 1107이 남음",
    } satisfies Record<SceneId, string>,
    thumb: { hitRatio: "히트율" },
  },
  en: {
    title: "Cache-aside runs",
    header: {
      fill: "600 reads of 200 keys, cold cache",
      ttl: "TTL 2 s, W updates only the database",
      deleteFirst: "Forced order: DEL, SET, UPDATE",
      staleSet: "Forced order: UPDATE, DEL, then R's SET",
      cold: "50 readers miss one cold key at once",
      lease: "Forced order, with a lease",
    } satisfies Record<SceneId, string>,
    outcome: {
      fill: "The hit ratio grows as the cache fills",
      ttl: "R reads 1007 until the TTL ends",
      deleteFirst: "The old value goes back in after the delete",
      staleSet: "A SET later than the database leaves the old value",
      cold: "One database query per miss",
      lease: "R1's late SET is refused, 1107 stays",
    } satisfies Record<SceneId, string>,
    thumb: { hitRatio: "hit ratio" },
  },
} as const satisfies Record<Locale, unknown>;
