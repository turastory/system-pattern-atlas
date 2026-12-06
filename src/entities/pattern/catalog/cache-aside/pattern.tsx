import type { Pattern } from "@/entities/pattern/model/pattern";

export const cacheAsidePattern: Pattern = {
  slug: "cache-aside",
  name: "Cache-Aside",
  nameKo: "캐시 어사이드",
  aliases: [
    "lazy loading",
    "look-aside",
    "look-aside cache",
    "demand-filled cache",
    "지연 로딩",
    "캐시 무효화",
    "stale set",
  ],
  kind: "pattern",
  category: "caching",
  summary: "캐시에 없으면 DB에서 읽어 캐시에 넣습니다",
  description:
    "애플리케이션이 캐시를 먼저 읽고, 없으면 DB에서 읽어 캐시에 넣는 패턴입니다. 쓸 때는 DB를 먼저 바꾸고 캐시 키를 지웁니다. 캐시는 DB 변경을 모르므로 TTL과 무효화로 낡은 값을 줄입니다. 무효화 뒤에 도착한 SET과 빈 키에 몰리는 미스는 Facebook memcache의 리스처럼 채울 권한을 한 요청에만 주는 장치로 막습니다.",
  tags: ["Redis", "PostgreSQL", "memcached", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/cache-aside/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/cache-aside/CacheAsideStory").then((m) => m.CacheAsideStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cache-aside/CacheAsideThumbnail").then(
      (m) => m.CacheAsideThumbnail,
    ),
  sources: [
    {
      fileName: "cacheAside.ts",
      role: "TypeScript (read, write then invalidate, and a lease; the recorded runs' client)",
      language: "typescript",
      load: () => import("@/snippets/cache-aside/cacheAside.ts?raw"),
    },
    {
      fileName: "cacheaside.go",
      role: "Go (the same reads and writes over any Redis client)",
      language: "go",
      load: () => import("@/snippets/cache-aside/cacheaside.go?raw"),
    },
    {
      fileName: "lease-set.lua",
      role: "Redis 7.4 script (store the loaded value only while the reader holds the lease)",
      language: "config",
      load: () => import("@/snippets/cache-aside/lease-set.lua?raw"),
    },
  ],
};
