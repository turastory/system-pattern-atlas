import type { Pattern } from "@/entities/pattern/model/pattern";

export const eventualConsistencyPattern: Pattern = {
  slug: "eventual-consistency",
  name: "Eventual Consistency",
  nameKo: "최종 일관성",
  aliases: [
    "eventually consistent",
    "eventually consistent read",
    "tunable consistency",
    "consistency level",
    "R + W > N",
    "ConsistentRead",
    "linearizability",
    "strong consistency",
    "선형화 가능성",
    "강한 일관성",
    "일관성 수준",
  ],
  kind: "concept",
  category: "consistency-model",
  summary:
    "새 쓰기가 멈추면 결국 모든 복제본이 같은 값이 되지만, 그 전에는 옛 값을 읽을 수 있습니다",
  description:
    "복제본이 쓰기를 비동기로 받는 저장소에서, 새 쓰기가 없으면 결국 모든 읽기가 마지막으로 쓴 값을 돌려준다는 보장입니다. 그 전까지 어떤 값을 돌려줄지는 정하지 않으므로, 옛 값을 읽거나 한 번 본 값보다 옛 값을 읽거나 방금 쓴 값을 못 볼 수 있습니다. Apache Cassandra는 요청마다 기다릴 복제본 수(일관성 수준)로, Amazon DynamoDB는 ConsistentRead로 읽는 쪽이 강도를 고릅니다. 완료된 쓰기를 항상 보는 선형화 가능성과 대비해 설명합니다.",
  tags: ["Apache Cassandra", "Amazon DynamoDB", "Amazon S3", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/eventual-consistency/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/eventual-consistency/EventualConsistencyDemo").then(
      (m) => m.EventualConsistencyDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/eventual-consistency/EventualConsistencyStory").then(
      (m) => m.EventualConsistencyStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/eventual-consistency/EventualConsistencyThumbnail").then(
      (m) => m.EventualConsistencyThumbnail,
    ),
  sources: [
    {
      fileName: "eventualConsistency.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/eventual-consistency/eventualConsistency.ts?raw"),
    },
    {
      fileName: "consistency.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/eventual-consistency/consistency.go?raw"),
    },
    {
      fileName: "application.conf",
      role: "Apache Cassandra Java driver config",
      language: "config",
      load: () => import("@/snippets/eventual-consistency/application.conf?raw"),
    },
  ],
};
