import type { Pattern } from "@/entities/pattern/model/pattern";

export const crdtPattern: Pattern = {
  slug: "crdt",
  name: "CRDT",
  nameKo: "CRDT",
  aliases: [
    "conflict-free replicated data type",
    "convergent replicated data type",
    "commutative replicated data type",
    "strong eventual consistency",
    "강한 최종 일관성",
    "G-Counter",
    "PN-Counter",
    "OR-Set",
    "add-wins set",
    "Automerge",
  ],
  kind: "concept",
  category: "consistency-model",
  summary: "어느 순서로 합쳐도 같은 결과가 나오는 자료 구조로 충돌 없이 복제합니다",
  description:
    "어느 복제본이든 조율 없이 바꿀 수 있고, 같은 업데이트를 받은 복제본은 결정적으로 같은 상태에 이르는 복제 자료형입니다. 상태 기반 CRDT는 교환, 결합, 멱등 법칙을 만족하는 병합으로 메시지 중복과 순서 바뀜에도 수렴하고, 연산 기반 CRDT는 교환 가능한 연산을 보통 인과 순서로 전달합니다. 카운터는 모든 증가와 감소를 반영하고, OR-Set은 같은 원소의 동시 추가와 삭제에서 추가를 남깁니다. 대신 꼬리표와 묘비 같은 메타데이터가 쌓이고, 하나만 골라야 하는 결정은 여전히 합의가 필요합니다. Riak KV 데이터 타입, Redis Active-Active, Automerge가 씁니다.",
  tags: ["Riak KV", "Redis", "Automerge", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/crdt/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/crdt/CrdtStory").then((m) => m.CrdtStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/crdt/CrdtThumbnail").then((m) => m.CrdtThumbnail),
  sources: [
    {
      fileName: "crdt.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/crdt/crdt.ts?raw"),
    },
    {
      fileName: "crdt.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/crdt/crdt.go?raw"),
    },
    {
      fileName: "carts-set-bucket-type.json",
      role: "Riak KV bucket type (set data type)",
      language: "config",
      load: () => import("@/snippets/crdt/carts-set-bucket-type.json?raw"),
    },
  ],
};
