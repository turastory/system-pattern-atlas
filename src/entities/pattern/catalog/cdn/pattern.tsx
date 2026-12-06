import type { Pattern } from "@/entities/pattern/model/pattern";

export const cdnPattern: Pattern = {
  slug: "cdn",
  name: "Content Delivery Network",
  nameKo: "콘텐츠 전송 네트워크",
  aliases: ["CDN", "edge cache", "PoP", "엣지 캐시", "origin shield", "tiered cache"],
  kind: "concept",
  category: "caching",
  summary: "사용자와 가까운 엣지 서버에 콘텐츠를 캐시해 원본까지 가지 않고 응답합니다",
  description:
    "사용자 가까이의 엣지 로케이션에 응답 사본을 캐시해, 대부분의 요청을 먼 원본 대신 가까운 곳에서 답하는 네트워크입니다. 저장 여부와 기간은 원본의 Cache-Control(s-maxage, max-age, private, no-store)과 Vary가, 어떤 요청이 사본을 함께 쓸지는 캐시 키가 정합니다. 엣지에서 답한 요청의 비율이 캐시 적중률이고, 엣지마다 사본을 따로 채우기 때문에 원본 앞에 쉴드나 계층 캐시를 둡니다. 바뀐 내용은 무효화나 버전 파일 이름으로 사용자에게 닿습니다.",
  tags: [
    "HTTP",
    "Cache-Control",
    "CloudFront",
    "Cloudflare",
    "Fastly",
    "TypeScript",
    "Go",
    "nginx.conf",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/cdn/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/cdn/CdnStory").then((m) => m.CdnStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cdn/CdnThumbnail").then((m) => m.CdnThumbnail),
  sources: [
    {
      fileName: "cacheKey.ts",
      role: "TypeScript (how long an edge may keep a response, and a normalized cache key)",
      language: "typescript",
      load: () => import("@/snippets/cdn/cacheKey.ts?raw"),
    },
    {
      fileName: "origin.go",
      role: "Go (the origin handler that sends Cache-Control and Vary; the recorded runs' origin)",
      language: "go",
      load: () => import("@/snippets/cdn/origin.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 config of the local edge and shield stand-ins the recorded runs used",
      language: "config",
      load: () => import("@/snippets/cdn/nginx.conf?raw"),
    },
  ],
};
