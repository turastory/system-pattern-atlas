import type { Pattern } from "@/entities/pattern/model/pattern";

export const staleWhileRevalidatePattern: Pattern = {
  slug: "stale-while-revalidate",
  name: "Stale-While-Revalidate",
  nameKo: "만료 값 먼저 응답",
  aliases: [
    "SWR",
    "stale-while-revalidate",
    "stale-if-error",
    "serve stale",
    "proxy_cache_background_update",
    "백그라운드 갱신",
  ],
  kind: "pattern",
  category: "caching",
  summary: "만료된 값을 먼저 돌려주고 뒤에서 새로 고칩니다",
  description:
    "캐시 사본이 만료된 뒤에도 정한 시간 동안은 옛 응답을 바로 주고, 원본에는 뒤에서 한 번만 다시 묻는 패턴입니다. RFC 5861의 Cache-Control 확장 stale-while-revalidate로 정하며 nginx, CDN, 브라우저가 읽습니다. 만료 순간의 대기와 원본으로 몰리는 요청을 줄이는 대신 창 안에서는 옛 응답이 나가고, 창이 지나거나 빈 캐시면 다시 원본을 기다립니다. 함께 쓰는 stale-if-error는 원본 장애 동안 옛 응답으로 답하게 합니다.",
  tags: ["HTTP", "Cache-Control", "nginx", "Fastly", "TypeScript", "Go", "nginx.conf"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/stale-while-revalidate/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/stale-while-revalidate/StaleWhileRevalidateStory").then(
      (m) => m.StaleWhileRevalidateStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/stale-while-revalidate/StaleWhileRevalidateThumbnail").then(
      (m) => m.StaleWhileRevalidateThumbnail,
    ),
  sources: [
    {
      fileName: "swrCache.ts",
      role: "TypeScript (an in-process cache with max-age, stale-while-revalidate and stale-if-error)",
      language: "typescript",
      load: () => import("@/snippets/stale-while-revalidate/swrCache.ts?raw"),
    },
    {
      fileName: "origin.go",
      role: "Go (the origin handler that sends the Cache-Control; the recorded runs' origin)",
      language: "go",
      load: () => import("@/snippets/stale-while-revalidate/origin.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 config the recorded runs used (background update, cache lock)",
      language: "config",
      load: () => import("@/snippets/stale-while-revalidate/nginx.conf?raw"),
    },
  ],
};
