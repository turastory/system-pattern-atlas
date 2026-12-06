import type { Pattern } from "@/entities/pattern/model/pattern";

export const requestCoalescingPattern: Pattern = {
  slug: "request-coalescing",
  name: "Request Coalescing",
  nameKo: "요청 합치기",
  aliases: [
    "singleflight",
    "request collapsing",
    "proxy_cache_lock",
    "duplicate call suppression",
    "요청 병합",
  ],
  kind: "pattern",
  category: "caching",
  summary: "같은 키의 동시 요청을 하나로 합쳐 원본에 한 번만 보냅니다",
  description:
    "같은 키를 읽는 요청이 동시에 오면 첫 요청만 원본을 부르고, 나머지는 진행 중인 그 호출을 기다려 같은 결과를 받는 패턴입니다. Go의 singleflight, nginx의 proxy_cache_lock, CloudFront와 Fastly의 request collapsing이 이 방식입니다. 캐시가 비는 순간 원본으로 몰리는 요청을 줄이는 대신, 합류한 요청은 첫 호출의 지연과 오류를 함께 받고, 한 프로세스 안의 합치기는 다른 인스턴스의 요청까지 합치지 못합니다.",
  tags: ["singleflight", "Go", "nginx", "CloudFront", "TypeScript", "nginx.conf"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/request-coalescing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/request-coalescing/RequestCoalescingStory").then(
      (m) => m.RequestCoalescingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/request-coalescing/RequestCoalescingThumbnail").then(
      (m) => m.RequestCoalescingThumbnail,
    ),
  sources: [
    {
      fileName: "coalesce.ts",
      role: "TypeScript (a Coalescer for a Node.js service, with maxAgeMs and an AbortSignal per caller)",
      language: "typescript",
      load: () => import("@/snippets/request-coalescing/coalesce.ts?raw"),
    },
    {
      fileName: "group.go",
      role: "Go (a singleflight-style Group with MaxAge and per-caller contexts; the recorded runs' fronts)",
      language: "go",
      load: () => import("@/snippets/request-coalescing/group.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 config the recorded runs used (proxy_cache_lock, lock timeout and age)",
      language: "config",
      load: () => import("@/snippets/request-coalescing/nginx.conf?raw"),
    },
  ],
};
