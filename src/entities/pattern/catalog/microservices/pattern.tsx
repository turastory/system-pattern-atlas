import type { Pattern } from "@/entities/pattern/model/pattern";

export const microservicesPattern: Pattern = {
  slug: "microservices",
  name: "Microservices",
  nameKo: "마이크로서비스",
  aliases: [
    "microservice architecture",
    "MSA",
    "monolith",
    "modular monolith",
    "independent deployment",
    "database per service",
    "microservice premium",
    "monolith first",
    "모놀리스",
    "모듈러 모놀리스",
    "독립 배포",
    "서비스별 DB",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "애플리케이션을 각자 프로세스에서 돌고 따로 배포하는 작은 서비스 여러 개로 나눕니다",
  description:
    "애플리케이션 하나를 비즈니스 기능 단위의 작은 서비스 여러 개로 만들고, 서비스마다 자기 프로세스와 DB를 두고 따로 배포하며 네트워크로 서로를 부릅니다. 팀이 다른 서비스를 다시 빌드하지 않고 자기 서비스를 고쳐 배포하고, 따로 늘릴 수 있습니다. 대가는 Fowler가 말한 프리미엄입니다. 서비스 사이 호출은 느리고 실패하거나 멈출 수 있으며, 여러 서비스에 걸친 변경에는 트랜잭션이 없어 타임아웃, 서킷 브레이커, 사가가 따라옵니다. 같은 Go 프로그램을 한 프로세스와 loopback HTTP 위의 서비스 세 개로 돌린 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Martin Fowler", "Microsoft", "Go", "TypeScript", "SQLite", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/microservices/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/microservices/MicroservicesStory").then(
      (m) => m.MicroservicesStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/microservices/MicroservicesThumbnail").then(
      (m) => m.MicroservicesThumbnail,
    ),
  sources: [
    {
      fileName: "placeOrder.ts",
      role: "TypeScript (an order service calling inventory and payment over HTTP, with a timeout per call and a compensating release)",
      language: "typescript",
      load: () => import("@/snippets/microservices/placeOrder.ts?raw"),
    },
    {
      fileName: "order.go",
      role: "Go (the same order flow with net/http clients, failure kinds and the release)",
      language: "go",
      load: () => import("@/snippets/microservices/order.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint depguard rules that stop one service's code from importing another's; checked with golangci-lint 2.15.0 in the recorded run",
      language: "config",
      load: () => import("@/snippets/microservices/golangci.yml?raw"),
    },
  ],
};
