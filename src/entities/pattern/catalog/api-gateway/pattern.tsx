import type { Pattern } from "@/entities/pattern/model/pattern";

export const apiGatewayPattern: Pattern = {
  slug: "api-gateway",
  name: "API Gateway",
  nameKo: "API 게이트웨이",
  aliases: [
    "BFF",
    "backends for frontends",
    "gateway routing",
    "gateway offloading",
    "gateway aggregation",
    "Envoy",
    "Zuul",
    "JWT",
    "edge gateway",
    "게이트웨이 라우팅",
    "게이트웨이 오프로딩",
    "게이트웨이 집계",
    "엣지 게이트웨이",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "모든 클라이언트 요청을 한 입구에서 받아 내부 서비스로 나눠 보냅니다",
  description:
    "여러 서비스 앞에 게이트웨이 하나를 두고 모든 클라이언트가 이 주소만 부릅니다. 게이트웨이는 경로를 보고 서비스를 고르고, 서비스에 닿기 전에 토큰을 검사하고 사용자별 한도를 걸며, 호출 하나에 여러 서비스의 답을 모아 돌려줄 수도 있습니다. 서비스를 나누거나 바꿔도 클라이언트는 그대로지만, 모든 요청이 홉 하나를 더 지나고 게이트웨이가 단일 장애점이 되지 않게 해야 합니다. Envoy 1.36.4 게이트웨이와 Go 서비스로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["Envoy", "JWT", "BFF", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/api-gateway/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/api-gateway/ApiGatewayStory").then((m) => m.ApiGatewayStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/api-gateway/ApiGatewayThumbnail").then(
      (m) => m.ApiGatewayThumbnail,
    ),
  sources: [
    {
      fileName: "gateway.ts",
      role: "TypeScript (token check, per-user bucket and path routing, in gateway order)",
      language: "typescript",
      load: () => import("@/snippets/api-gateway/gateway.ts?raw"),
    },
    {
      fileName: "gateway.go",
      role: "Go (a small gateway with httputil.ReverseProxy and an aggregation handler)",
      language: "go",
      load: () => import("@/snippets/api-gateway/gateway.go?raw"),
    },
    {
      fileName: "gateway.yaml",
      role: "Envoy gateway: path routes, jwt_authn and a local rate limit per user",
      language: "config",
      load: () => import("@/snippets/api-gateway/gateway.yaml?raw"),
    },
  ],
};
