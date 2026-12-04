import type { Pattern } from "@/entities/pattern/model/pattern";

export const causalConsistencyPattern: Pattern = {
  slug: "causal-consistency",
  name: "Causal Consistency",
  nameKo: "인과적 일관성",
  aliases: [
    "causal",
    "causal+",
    "causally consistent session",
    "인과 일관성",
    "인과적 세션",
    "potential causality",
    "잠재적 인과 관계",
    "afterClusterTime",
    "COPS",
  ],
  kind: "concept",
  category: "consistency-model",
  summary: "원인이 된 쓰기를 결과보다 먼저 보게 보장합니다",
  description:
    "인과 관계가 있는 연산을 모든 프로세스가 같은 순서로 보게 하는 일관성 모델입니다. 질문을 읽고 쓴 답글은 어느 복제본에서도 질문 뒤에 보이지만, 서로를 모르고 한 동시 쓰기의 순서는 정하지 않습니다. COPS 같은 구현에서는 복제본이 쓰기에 붙은 의존성이 채워질 때까지 적용을 미루고, 동시 쓰기를 마지막 쓰기 승리 같은 같은 규칙으로 수렴시킵니다(causal+). 같은 서버에 붙은 클라이언트에게는 분할 중에도 답할 수 있어, 선형화 가능성보다 약하지만 더 가용합니다. MongoDB는 majority read/write concern의 인과적 세션으로 제공합니다.",
  tags: ["MongoDB", "COPS", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/causal-consistency/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/causal-consistency/CausalConsistencyStory").then(
      (m) => m.CausalConsistencyStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/causal-consistency/CausalConsistencyThumbnail").then(
      (m) => m.CausalConsistencyThumbnail,
    ),
  sources: [
    {
      fileName: "causalStore.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/causal-consistency/causalStore.ts?raw"),
    },
    {
      fileName: "causal.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/causal-consistency/causal.go?raw"),
    },
    {
      fileName: "setDefaultRWConcern.json",
      role: "MongoDB setDefaultRWConcern command",
      language: "config",
      load: () => import("@/snippets/causal-consistency/setDefaultRWConcern.json?raw"),
    },
  ],
};
