import type { Pattern } from "@/entities/pattern/model/pattern";

export const compensatingTransactionPattern: Pattern = {
  slug: "compensating-transaction",
  name: "Compensating Transaction",
  nameKo: "보상 트랜잭션",
  aliases: [
    "compensation",
    "보상",
    "compensating action",
    "보상 동작",
    "undo",
    "semantic undo",
    "의미상 되돌리기",
    "apology",
    "사과",
    "compensation handler",
  ],
  kind: "pattern",
  category: "distributed-tx",
  summary: "이미 커밋한 단계를 반대 동작으로 상쇄해 되돌립니다",
  description:
    "여러 서비스나 저장소에 걸친 작업에서 한 단계가 실패하면, 이미 커밋한 단계는 롤백할 수 없습니다. 보상 트랜잭션은 예약 취소나 환불처럼 반대 효과를 내는 새 연산으로 그 효과를 상쇄합니다. 보상이 원래 상태를 되살린다는 보장은 없습니다. 보상도 실패할 수 있으므로 진행 기록과 멱등 키를 두고 성공할 때까지 재시도합니다.",
  tags: ["Temporal", "Camunda", "Azure", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/compensating-transaction/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/compensating-transaction/CompensatingTransactionStory").then(
      (m) => m.CompensatingTransactionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/compensating-transaction/CompensatingTransactionThumbnail").then(
      (m) => m.CompensatingTransactionThumbnail,
    ),
  sources: [
    {
      fileName: "compensation.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/compensating-transaction/compensation.ts?raw"),
    },
    {
      fileName: "compensation.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/compensating-transaction/compensation.go?raw"),
    },
    {
      fileName: "hotel-compensation.sql",
      role: "PostgreSQL",
      language: "config",
      load: () => import("@/snippets/compensating-transaction/hotel-compensation.sql?raw"),
    },
  ],
};
