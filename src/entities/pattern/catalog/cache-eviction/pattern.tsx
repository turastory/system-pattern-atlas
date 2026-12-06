import type { Pattern } from "@/entities/pattern/model/pattern";

export const cacheEvictionPattern: Pattern = {
  slug: "cache-eviction",
  name: "Cache Eviction Policy",
  nameKo: "캐시 축출 정책",
  aliases: [
    "LRU",
    "LFU",
    "maxmemory-policy",
    "eviction policy",
    "캐시 교체 정책",
    "allkeys-lru",
    "allkeys-lfu",
    "volatile-ttl",
  ],
  kind: "concept",
  category: "caching",
  summary: "캐시 메모리가 한도에 닿으면 어떤 키를 지울지 정하는 규칙입니다",
  description:
    "캐시가 메모리 한도에 닿았을 때 어떤 키를 지울지 정하는 규칙입니다. Redis는 maxmemory를 넘기면 maxmemory-policy대로 키를 지우고, 기본값 noeviction은 지우지 않고 쓰기를 거부합니다. 가장 오래 안 쓴 키를 지우는 LRU는 일부 키가 읽기 대부분을 차지할 때 잘 맞지만, 한 번만 읽힐 키가 많이 지나가면 인기 키를 잃습니다. 읽힌 횟수를 세는 LFU는 그런 스캔에도 인기 키를 지키는 대신 과거 빈도를 오래 기억합니다.",
  tags: ["Redis", "LRU", "LFU", "Memcached", "TypeScript", "Go", "redis.conf"],
  loadGuide: () => import("@/entities/pattern/catalog/cache-eviction/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/cache-eviction/CacheEvictionStory").then(
      (m) => m.CacheEvictionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cache-eviction/CacheEvictionThumbnail").then(
      (m) => m.CacheEvictionThumbnail,
    ),
  sources: [
    {
      fileName: "evictionWorkload.ts",
      role: "TypeScript (the recorded runs' Zipf workload and cache-aside read, with hit ratio)",
      language: "typescript",
      load: () => import("@/snippets/cache-eviction/evictionWorkload.ts?raw"),
    },
    {
      fileName: "policy.go",
      role: "Go (an in-process LRU and LFU cache, and a scan that tells them apart)",
      language: "go",
      load: () => import("@/snippets/cache-eviction/policy.go?raw"),
    },
    {
      fileName: "redis.conf",
      role: "Redis 7.4 config the recorded runs started with (maxmemory, maxmemory-policy, LFU)",
      language: "config",
      load: () => import("@/snippets/cache-eviction/redis.conf?raw"),
    },
  ],
};
