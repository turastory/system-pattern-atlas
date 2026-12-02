import type { Pattern } from "@/entities/pattern/model/pattern";

export const sagaPattern: Pattern = {
  slug: "saga",
  name: "Saga",
  nameKo: "사가",
  aliases: [
    "saga pattern",
    "사가 패턴",
    "orchestration saga",
    "오케스트레이션 사가",
    "choreography saga",
    "코레오그래피 사가",
    "compensating transaction",
    "보상 트랜잭션",
    "pivot transaction",
    "semantic lock",
    "long-lived transaction",
  ],
  kind: "pattern",
  category: "distributed-tx",
  summary: "긴 작업을 로컬 트랜잭션 여러 개로 나누고 실패하면 보상 트랜잭션으로 되돌립니다",
  description:
    "여러 서비스에 걸친 업무를 서비스마다 커밋하는 로컬 트랜잭션의 순서로 실행합니다. 한 단계가 실패하면 이미 커밋한 단계의 보상 트랜잭션을 최근 것부터 실행합니다. 보상은 롤백이 아니라 반대 효과를 내는 새 트랜잭션이고, 단계 사이의 중간 상태는 다른 요청에 보입니다.",
  tags: ["AWS Step Functions", "Temporal", "Camunda", "Eventuate Tram", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/saga/guide").then((m) => m.guide),
  loadPreview: () => import("@/entities/pattern/catalog/saga/SagaDemo").then((m) => m.SagaDemo),
  loadStory: () => import("@/entities/pattern/catalog/saga/SagaStory").then((m) => m.SagaStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/saga/SagaThumbnail").then((m) => m.SagaThumbnail),
  sources: [
    {
      fileName: "saga.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/saga/saga.ts?raw"),
    },
    {
      fileName: "saga.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/saga/saga.go?raw"),
    },
    {
      fileName: "order-saga.asl.json",
      role: "AWS Step Functions state machine (Amazon States Language)",
      language: "config",
      load: () => import("@/snippets/saga/order-saga.asl.json?raw"),
    },
  ],
};
