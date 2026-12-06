import type { Pattern } from "@/entities/pattern/model/pattern";

export const horizontalScalingPattern: Pattern = {
  slug: "horizontal-scaling",
  name: "Horizontal and Vertical Scaling",
  nameKo: "수평 확장과 수직 확장",
  aliases: [
    "scale out",
    "scale up",
    "수평 확장",
    "수직 확장",
    "스케일 아웃",
    "스케일 업",
    "stateless service",
    "Universal Scalability Law",
  ],
  kind: "concept",
  category: "partitioning",
  summary:
    "인스턴스 수를 늘려 부하를 나누는 수평 확장과 한 인스턴스의 사양을 키우는 수직 확장을 구분합니다",
  description:
    "수직 확장(scale up)은 한 인스턴스의 CPU, 메모리 같은 용량을 키우고, 수평 확장(scale out)은 같은 인스턴스를 더 띄워 로드 밸런서가 요청을 나누게 합니다. 수직 확장은 코드를 바꾸지 않아도 되지만 머신 크기에 끝이 있고 재배포 동안 멈추는 경우가 많습니다. 수평 확장은 인스턴스를 더하는 동안에도 기존 인스턴스가 요청을 받지만, 모든 인스턴스가 함께 쓰는 DB나 잠금이 있으면 처리량이 그 한계에서 멈추고, 세션 같은 상태를 인스턴스 메모리에 두면 다음 요청이 다른 인스턴스로 갈 때 깨집니다.",
  tags: ["nginx", "Go", "PostgreSQL", "Kubernetes", "Azure", "TypeScript", "USL"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/horizontal-scaling/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/horizontal-scaling/HorizontalScalingStory").then(
      (m) => m.HorizontalScalingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/horizontal-scaling/HorizontalScalingThumbnail").then(
      (m) => m.HorizontalScalingThumbnail,
    ),
  sources: [
    {
      fileName: "usl.ts",
      role: "TypeScript (the Universal Scalability Law, fitting alpha and beta to measurements; the recorded runs' fits)",
      language: "typescript",
      load: () => import("@/snippets/horizontal-scaling/usl.ts?raw"),
    },
    {
      fileName: "server.go",
      role: "Go (a service any instance can answer, with sessions behind a SessionStore; ran in every app container)",
      language: "go",
      load: () => import("@/snippets/horizontal-scaling/server.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx config the recorded runs checked with nginx -t and served every run through",
      language: "config",
      load: () => import("@/snippets/horizontal-scaling/nginx.conf?raw"),
    },
  ],
};
