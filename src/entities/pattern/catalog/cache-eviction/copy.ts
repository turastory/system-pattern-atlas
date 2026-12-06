import type { SceneId } from "@/entities/pattern/catalog/cache-eviction/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the cache-eviction scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "캐시 축출 정책 실행 기록",
    header: {
      noeviction: "maxmemory-policy noeviction",
      lru: "maxmemory-policy allkeys-lru",
      scanLru: "allkeys-lru, 6만 번째 읽기 뒤 스캔",
      scanLfu: "allkeys-lfu, 6만 번째 읽기 뒤 스캔",
      volatileTtl: "volatile-ttl, 모든 SET에 무작위 TTL",
    } satisfies Record<SceneId, string>,
    axis: { reads: "읽기 10만 번", ratio: "적중률" },
    scan: "스캔",
    evicted: (count: number) => `축출 ${count.toLocaleString("ko-KR")}`,
    refused: (count: number) => `거부된 SET ${count.toLocaleString("ko-KR")}`,
    hot: (count: number) => `상위 키 100개 중 ${count}개 남음`,
    outcome: {
      ratio: (value: string) => `적중률 ${value}%`,
      refused: (count: number) => `SET ${count.toLocaleString("ko-KR")}번 거부`,
      afterScan: (value: string) => `스캔 직후 적중률 ${value}%`,
    },
    thumb: { lru: "LRU", lfu: "LFU" },
  },
  en: {
    title: "Cache eviction runs",
    header: {
      noeviction: "maxmemory-policy noeviction",
      lru: "maxmemory-policy allkeys-lru",
      scanLru: "allkeys-lru, scan after read 60,000",
      scanLfu: "allkeys-lfu, scan after read 60,000",
      volatileTtl: "volatile-ttl, a random TTL on every SET",
    } satisfies Record<SceneId, string>,
    axis: { reads: "100,000 reads", ratio: "hit ratio" },
    scan: "scan",
    evicted: (count: number) => `evicted ${count.toLocaleString("en-US")}`,
    refused: (count: number) => `SETs refused ${count.toLocaleString("en-US")}`,
    hot: (count: number) => `${count} of the top 100 keys left`,
    outcome: {
      ratio: (value: string) => `Hit ratio ${value}%`,
      refused: (count: number) => `${count.toLocaleString("en-US")} SETs refused`,
      afterScan: (value: string) => `Hit ratio ${value}% after the scan`,
    },
    thumb: { lru: "LRU", lfu: "LFU" },
  },
} as const satisfies Record<Locale, unknown>;
