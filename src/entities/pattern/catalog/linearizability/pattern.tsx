import type { Pattern } from "@/entities/pattern/model/pattern";

export const linearizabilityPattern: Pattern = {
  slug: "linearizability",
  name: "Linearizability",
  nameKo: "선형화 가능성",
  aliases: [
    "linearizable",
    "strong consistency",
    "atomic consistency",
    "강한 일관성",
    "원자적 일관성",
    "strict serializability",
    "엄격한 직렬화 가능성",
    "remote_apply",
    "--consistency=s",
  ],
  kind: "concept",
  category: "consistency-model",
  summary: "모든 연산이 호출과 응답 사이 한 시점에 일어난 것처럼 보입니다",
  description:
    "값 하나에 대한 각 읽기와 쓰기가 호출과 응답 사이 어느 한 순간에 즉시 일어난 것처럼 보인다는 조건입니다. 한 연산이 끝난 뒤 시작한 연산은 그 결과나 더 새 결과를 봐야 하므로, 복제본이 여럿이어도 복사본이 하나인 것처럼 동작합니다. PostgreSQL 비동기 복제본 읽기는 이를 지키지 않고, etcd는 키-값 연산을 Raft 합의로 선형화합니다. 분할 중에는 일부 노드가 답하지 못하는 대가가 있고, 트랜잭션의 직렬화 가능성과는 다른 조건입니다.",
  tags: ["PostgreSQL", "etcd", "MongoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/linearizability/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/linearizability/LinearizabilityStory").then(
      (m) => m.LinearizabilityStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/linearizability/LinearizabilityThumbnail").then(
      (m) => m.LinearizabilityThumbnail,
    ),
  sources: [
    {
      fileName: "linearizability.ts",
      role: "TypeScript (history checker)",
      language: "typescript",
      load: () => import("@/snippets/linearizability/linearizability.ts?raw"),
    },
    {
      fileName: "linearizability.go",
      role: "Go (history checker)",
      language: "go",
      load: () => import("@/snippets/linearizability/linearizability.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL primary (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/linearizability/postgresql.conf?raw"),
    },
  ],
};
