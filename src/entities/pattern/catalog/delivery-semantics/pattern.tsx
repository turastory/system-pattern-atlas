import type { Pattern } from "@/entities/pattern/model/pattern";

export const deliverySemanticsPattern: Pattern = {
  slug: "delivery-semantics",
  name: "Delivery Semantics",
  nameKo: "전달 보장 수준",
  aliases: [
    "at-most-once",
    "at-least-once",
    "exactly-once",
    "최대 한 번",
    "최소 한 번",
    "정확히 한 번",
    "exactly-once semantics",
    "EOS",
    "idempotent producer",
    "멱등 프로듀서",
    "read_committed",
  ],
  kind: "concept",
  category: "messaging",
  summary:
    "커밋을 처리 앞에 두면 최대 한 번, 뒤에 두면 최소 한 번이고, 정확히 한 번은 범위가 정해져 있습니다",
  description:
    "컨슈머가 오프셋을 처리 전에 커밋하면 그 사이에 죽을 때 메시지를 잃고(최대 한 번), 처리 뒤에 커밋하면 같은 메시지를 다시 받습니다(최소 한 번). 프로듀서도 ack를 잃으면 다시 보내 같은 메시지를 두 번 쓸 수 있습니다. Kafka는 멱등 프로듀서와 트랜잭션, read_committed로 Kafka 안의 읽기와 쓰기를 정확히 한 번으로 만들지만, 메일이나 외부 API 호출 같은 효과는 그 범위 밖입니다.",
  tags: ["Kafka", "Amazon SQS", "Google Pub/Sub", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/delivery-semantics/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/delivery-semantics/DeliverySemanticsDemo").then(
      (m) => m.DeliverySemanticsDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/delivery-semantics/DeliverySemanticsStory").then(
      (m) => m.DeliverySemanticsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/delivery-semantics/DeliverySemanticsThumbnail").then(
      (m) => m.DeliverySemanticsThumbnail,
    ),
  sources: [
    {
      fileName: "deliverySemantics.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/delivery-semantics/deliverySemantics.ts?raw"),
    },
    {
      fileName: "delivery.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/delivery-semantics/delivery.go?raw"),
    },
    {
      fileName: "processor.properties",
      role: "Kafka client config",
      language: "config",
      load: () => import("@/snippets/delivery-semantics/processor.properties?raw"),
    },
  ],
};
