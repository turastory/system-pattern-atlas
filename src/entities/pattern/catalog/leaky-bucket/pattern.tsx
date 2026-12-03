import type { Pattern } from "@/entities/pattern/model/pattern";

export const leakyBucketPattern: Pattern = {
  slug: "leaky-bucket",
  name: "Leaky Bucket",
  nameKo: "리키 버킷",
  aliases: [
    "leaky bucket algorithm",
    "리키 버킷 알고리즘",
    "GCRA",
    "generic cell rate algorithm",
    "limit_req",
    "burst",
    "nodelay",
    "traffic shaping",
  ],
  kind: "concept",
  category: "flow-control",
  summary: "요청을 일정한 속도로 내보내거나, 같은 속도로 줄어드는 카운터로 받을 요청을 고릅니다",
  description:
    "리키 버킷은 두 가지 방식을 가리킵니다. 큐로서의 리키 버킷은 요청을 담아 두고 일정 속도로 하나씩 내보내, 넘치는 요청은 버리고 출력 간격을 고르게 만듭니다. 미터로서의 리키 버킷은 일정 속도로 줄어드는 카운터로 요청이 한도 안인지만 판정하고, 받은 요청은 바로 보냅니다. 미터는 GCRA와 같고, 토큰 버킷과 같은 요청을 받습니다. nginx limit_req는 미터로 받을 요청을 고르고 burst 안의 요청을 늦춰 큐처럼 내보냅니다.",
  tags: ["nginx", "GCRA", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/leaky-bucket/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/leaky-bucket/LeakyBucketStory").then(
      (m) => m.LeakyBucketStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/leaky-bucket/LeakyBucketThumbnail").then(
      (m) => m.LeakyBucketThumbnail,
    ),
  sources: [
    {
      fileName: "leakyBucket.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/leaky-bucket/leakyBucket.ts?raw"),
    },
    {
      fileName: "leaky_bucket.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/leaky-bucket/leaky_bucket.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx limit_req",
      language: "config",
      load: () => import("@/snippets/leaky-bucket/nginx.conf?raw"),
    },
  ],
};
