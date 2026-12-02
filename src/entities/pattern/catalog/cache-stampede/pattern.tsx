import type { Pattern } from "@/entities/pattern/model/pattern";

export const cacheStampedePattern: Pattern = {
  slug: "cache-stampede",
  name: "Cache Stampede",
  nameKo: "캐시 스탬피드",
  aliases: [
    "dog-pile",
    "dogpile",
    "cache miss storm",
    "cache choking",
    "캐시 미스 폭주",
    "proxy_cache_lock",
    "XFetch",
    "singleflight",
  ],
  kind: "failure",
  category: "overload",
  summary:
    "인기 캐시 키가 만료되는 순간 많은 요청이 함께 미스를 보고 원본 DB에서 같은 값을 다시 계산합니다",
  description:
    "캐시는 인기 키를 만료되거나 비워질 때까지 대신 답합니다. 첫 요청이 새 값을 다시 넣기 전까지는 모든 요청이 미스를 보고 같은 비싼 쿼리를 실행합니다. 그 구간에 들어오는 요청 수는 요청률과 재계산 시간의 곱이고, 동시 재계산이 서로를 느리게 해 구간이 더 길어집니다. 잠금, 만료 값 응답, 조기 재계산으로 이 요청들이 DB까지 가지 않게 막습니다.",
  tags: ["nginx", "Varnish", "memcached", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/cache-stampede/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/cache-stampede/CacheStampedeDemo").then(
      (m) => m.CacheStampedeDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/cache-stampede/CacheStampedeStory").then(
      (m) => m.CacheStampedeStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cache-stampede/CacheStampedeThumbnail").then(
      (m) => m.CacheStampedeThumbnail,
    ),
  sources: [
    {
      fileName: "stampede.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/cache-stampede/stampede.ts?raw"),
    },
    {
      fileName: "stampede.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/cache-stampede/stampede.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx",
      language: "config",
      load: () => import("@/snippets/cache-stampede/nginx.conf?raw"),
    },
  ],
};
