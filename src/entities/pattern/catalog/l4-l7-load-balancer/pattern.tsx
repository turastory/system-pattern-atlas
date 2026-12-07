import type { Pattern } from "@/entities/pattern/model/pattern";

export const l4L7LoadBalancerPattern: Pattern = {
  slug: "l4-l7-load-balancer",
  name: "L4 vs L7 Load Balancer",
  nameKo: "L4와 L7 로드 밸런서",
  aliases: [
    "NLB",
    "ALB",
    "Network Load Balancer",
    "Application Load Balancer",
    "tcp_proxy",
    "connection-level load balancing",
    "request-level load balancing",
    "PROXY protocol",
    "gRPC load balancing",
    "4계층 로드 밸런서",
    "7계층 로드 밸런서",
    "연결 단위 분산",
  ],
  kind: "concept",
  category: "load-balancing",
  summary: "L4는 TCP 연결 단위로 대상을 고르고 L7은 HTTP 요청의 경로와 헤더를 보고 대상을 고릅니다",
  description:
    "L4 로드 밸런서는 TCP 연결이 열릴 때 대상을 고르고 연결 안의 바이트를 그대로 옮깁니다. 연결이 오래 살면 그 연결의 요청이 모두 한 대상에 몰리고, HTTP/2와 gRPC에서는 모든 요청이 한 백엔드에 고정될 수 있습니다. L7 로드 밸런서는 HTTP를 해석해 요청마다 대상을 고르고, 경로로 규칙을 나누고, 5xx를 다른 대상에 재시도합니다. 그 대가로 요청마다 처리 비용이 들고, 백엔드는 클라이언트 주소를 PROXY 프로토콜이나 X-Forwarded-For로 따로 받아야 합니다. Envoy 1.36.4로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["Envoy", "AWS NLB", "AWS ALB", "gRPC", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/l4-l7-load-balancer/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/l4-l7-load-balancer/L4L7LoadBalancerStory").then(
      (m) => m.L4L7LoadBalancerStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/l4-l7-load-balancer/L4L7LoadBalancerThumbnail").then(
      (m) => m.L4L7LoadBalancerThumbnail,
    ),
  sources: [
    {
      fileName: "balancer.ts",
      role: "TypeScript (where L4 and L7 pick a backend, PROXY v1 parsing)",
      language: "typescript",
      load: () => import("@/snippets/l4-l7-load-balancer/balancer.ts?raw"),
    },
    {
      fileName: "proxyproto.go",
      role: "Go (a listener that reads the PROXY v1 header)",
      language: "go",
      load: () => import("@/snippets/l4-l7-load-balancer/proxyproto.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy L4 and L7 listeners",
      language: "config",
      load: () => import("@/snippets/l4-l7-load-balancer/envoy.yaml?raw"),
    },
  ],
};
