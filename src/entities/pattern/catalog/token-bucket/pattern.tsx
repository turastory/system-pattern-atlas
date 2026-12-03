import type { Pattern } from "@/entities/pattern/model/pattern";

export const tokenBucketPattern: Pattern = {
  slug: "token-bucket",
  name: "Token Bucket",
  nameKo: "토큰 버킷",
  aliases: [
    "token bucket algorithm",
    "토큰 버킷 알고리즘",
    "burst",
    "burstLimit",
    "rateLimit",
    "x/time/rate",
    "TBF",
    "max_tokens",
    "tokens_per_fill",
  ],
  kind: "concept",
  category: "flow-control",
  summary: "일정 속도로 채워지는 토큰을 꺼내 쓰며 순간 몰림(burst)을 버킷 크기만큼 허용합니다",
  description:
    "버킷은 정해진 수의 토큰을 담고 가득 찬 채 시작합니다. 토큰은 초당 정해진 개수만큼 다시 차고, 요청마다 토큰 하나를 꺼내 씁니다. 토큰이 없으면 요청을 거절하거나 다음 토큰까지 기다리게 합니다. 그래서 평균 속도는 충전 속도로, 한 번에 몰리는 양은 버킷 크기로 정해집니다. AWS API Gateway, Envoy local_ratelimit, golang.org/x/time/rate, Linux tc의 TBF가 이 방식을 씁니다.",
  tags: ["AWS API Gateway", "Envoy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/token-bucket/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/token-bucket/TokenBucketStory").then(
      (m) => m.TokenBucketStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/token-bucket/TokenBucketThumbnail").then(
      (m) => m.TokenBucketThumbnail,
    ),
  sources: [
    {
      fileName: "tokenBucket.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/token-bucket/tokenBucket.ts?raw"),
    },
    {
      fileName: "token_bucket.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/token-bucket/token_bucket.go?raw"),
    },
    {
      fileName: "api-gateway.yaml",
      role: "AWS API Gateway (CloudFormation)",
      language: "config",
      load: () => import("@/snippets/token-bucket/api-gateway.yaml?raw"),
    },
  ],
};
