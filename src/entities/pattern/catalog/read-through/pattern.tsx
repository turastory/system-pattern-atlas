import type { Pattern } from "@/entities/pattern/model/pattern";

export const readThroughPattern: Pattern = {
  slug: "read-through",
  name: "Read-Through Cache",
  nameKo: "리드 스루",
  aliases: [
    "read through",
    "read-through caching",
    "loading cache",
    "LoadingCache",
    "CacheLoader",
    "refresh-ahead",
    "리프레시 어헤드",
  ],
  kind: "pattern",
  category: "caching",
  summary: "애플리케이션은 캐시만 읽고 캐시에 없으면 캐시가 직접 원본에서 가져와 채웁니다",
  description:
    "애플리케이션은 캐시에만 묻고, 미스면 캐시가 설정된 로더로 원본을 읽어 채운 뒤 돌려주는 패턴입니다. Coherence의 CacheStore, Caffeine의 CacheLoader, DAX가 이렇게 동작합니다. 같은 키의 동시 미스는 진행 중인 로드를 기다리게 해 원본 읽기를 한 번으로 줄일 수 있습니다. 원본이 다른 경로로 바뀌면 만료 전까지 옛 값을 주므로 만료와 리프레시 어헤드로 그 시간을 줄입니다.",
  tags: ["Caffeine", "Coherence", "DAX", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/read-through/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/read-through/ReadThroughStory").then(
      (m) => m.ReadThroughStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/read-through/ReadThroughThumbnail").then(
      (m) => m.ReadThroughThumbnail,
    ),
  sources: [
    {
      fileName: "readThrough.ts",
      role: "TypeScript (a loading cache with coalescing, expiry and refresh-ahead; the recorded runs' cache)",
      language: "typescript",
      load: () => import("@/snippets/read-through/readThrough.ts?raw"),
    },
    {
      fileName: "loadingcache.go",
      role: "Go (a generic loading cache that loads each cold key once)",
      language: "go",
      load: () => import("@/snippets/read-through/loadingcache.go?raw"),
    },
    {
      fileName: "application.properties",
      role: "Spring Boot with Caffeine (spec checked by Caffeine 3.3.1)",
      language: "config",
      load: () => import("@/snippets/read-through/application.properties?raw"),
    },
  ],
};
