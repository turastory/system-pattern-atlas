import type { Locale } from "@/shared/i18n/locale";

/** Words on the cache stampede stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "캐시 스탬피드 시뮬레이션",
    users: "사용자",
    cache: "nginx 캐시",
    perSecond: (value: number) => `${value}/s`,
    seconds: (ms: number) => `${(ms / 1000).toFixed(1)}s`,
    longestWait: "가장 긴 대기",
    burstQueries: "만료당 DB 쿼리",
    steps: {
      fresh: (seconds: string) => `신선, ${seconds} 남음`,
      expired: "키 만료",
      empty: "빈 캐시",
      dbQueue: (queued: number) => `DB 대기열 ${queued}`,
    },
    status: {
      fresh: (seconds: string) => `만료까지 ${seconds}`,
      stampede: (count: number) => `스탬피드, DB 쿼리 ${count}`,
      locked: (count: number) => `잠금, ${count}개 대기`,
      stale: "만료 사본으로 응답 중",
      refresh: "한 쿼리로 갱신 중",
      refilled: (count: number) => `다시 채움, 쿼리 ${count}`,
    },
    story: {
      at: (seconds: string) => `${seconds}초`,
      waiting: "응답 대기",
    },
  },
  en: {
    title: "Cache stampede simulation",
    users: "Users",
    cache: "nginx cache",
    perSecond: (value: number) => `${value}/s`,
    seconds: (ms: number) => `${(ms / 1000).toFixed(1)}s`,
    longestWait: "Longest wait",
    burstQueries: "DB queries per expiry",
    steps: {
      fresh: (seconds: string) => `fresh, ${seconds} left`,
      expired: "key expired",
      empty: "empty cache",
      dbQueue: (queued: number) => `DB queue ${queued}`,
    },
    status: {
      fresh: (seconds: string) => `expires in ${seconds}`,
      stampede: (count: number) => `stampede, ${count} DB queries`,
      locked: (count: number) => `locked, ${count} waiting`,
      stale: "serving the stale copy",
      refresh: "one query refreshing",
      refilled: (count: number) => `refilled, ${count} ${count === 1 ? "query" : "queries"}`,
    },
    story: {
      at: (seconds: string) => `${seconds} s`,
      waiting: "Waiting",
    },
  },
} as const satisfies Record<Locale, unknown>;
