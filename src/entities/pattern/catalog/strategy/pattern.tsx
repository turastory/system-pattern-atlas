import type { Pattern } from "@/entities/pattern/model/pattern";

export const strategyPattern: Pattern = {
  slug: "strategy",
  name: "Strategy",
  nameKo: "전략",
  aliases: [
    "Strategy pattern",
    "Policy",
    "Policy pattern",
    "pluggable algorithm",
    "전략 패턴",
    "정책 패턴",
    "스트래티지",
  ],
  kind: "pattern",
  category: "gof-behavioral",
  summary: "알고리즘을 객체로 감싸 실행 중에 바꿔 끼웁니다",
  description:
    "GoF 행동 패턴입니다. 같은 일을 하는 알고리즘들을 하나의 인터페이스 뒤에 두고, 알고리즘을 쓰는 쪽인 컨텍스트는 그 인터페이스만 부릅니다. 정책을 고르는 일이 여러 함수에 흩어진 switch에서 한곳, 흔히 설정의 이름으로 찾는 레지스트리로 모입니다. 대가로 타입과 파일이 늘고, 고르는 쪽은 전략의 차이를 알아야 합니다. 작은 Go 재시도 lab에서 지수 백오프 정책을 더할 때 switch 쪽과 전략 쪽에서 바뀐 파일을 세고, 부하 분산 정책을 이름으로 고르는 gRPC 서비스 설정을 grpc-go로 검사하고, switch와 인터페이스 호출과 함수 값을 벤치마크한 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "gRPC"],
  loadGuide: () => import("@/entities/pattern/catalog/strategy/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/strategy/StrategyStory").then((m) => m.StrategyStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/strategy/StrategyThumbnail").then(
      (m) => m.StrategyThumbnail,
    ),
  sources: [
    {
      fileName: "backoffPolicy.ts",
      role: "TypeScript (backoff policies as a function type, a registry keyed by the policy name in the config, and a retry loop that only calls the policy)",
      language: "typescript",
      load: () => import("@/snippets/strategy/backoffPolicy.ts?raw"),
    },
    {
      fileName: "strategy.go",
      role: "Go (a Policy interface, a PolicyFunc adapter for plain functions, and FromConfig picking a policy by name; the test checks every policy and the rejected configs)",
      language: "go",
      load: () => import("@/snippets/strategy/strategy.go?raw"),
    },
    {
      fileName: "service-config.json",
      role: "gRPC service config that names the load balancing policy in order of preference and sets a retryPolicy; accepted by grpc-go 1.83.2 in the recorded run",
      language: "config",
      load: () => import("@/snippets/strategy/service-config.json?raw"),
    },
  ],
};
