import type { Pattern } from "@/entities/pattern/model/pattern";

export const quorumPattern: Pattern = {
  slug: "quorum",
  name: "Quorum",
  nameKo: "쿼럼",
  aliases: [
    "R+W>N",
    "majority",
    "과반",
    "W + R > N",
    "QUORUM",
    "sloppy quorum",
    "느슨한 쿼럼",
    "hinted handoff",
  ],
  kind: "concept",
  category: "consensus",
  summary:
    "정해진 수(보통 과반) 이상의 노드가 응답해야 읽기나 쓰기가 성립하게 해 두 집합이 반드시 겹치게 합니다",
  description:
    "읽기나 쓰기가 성립하는 데 필요한 최소 응답 수입니다. 복제본 N개에서 쓰기 응답 수 W와 읽기 응답 수 R의 합이 N보다 크면 읽기가 최근 쓰기를 받은 노드를 적어도 하나 만납니다. 과반 쿼럼은 N - (N/2 + 1)개의 장애를 견디므로, 멤버를 짝수로 늘려도 견디는 장애 수는 늘지 않습니다. 느슨한 쿼럼은 장애 중에도 쓰기를 받는 대신 겹침 보장을 내줍니다. 쿼럼만으로는 선형화 가능성이 되지 않으며, 읽기도 쿼럼을 거치거나 합의가 필요합니다.",
  tags: ["Cassandra", "etcd", "Dynamo", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/quorum/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/quorum/QuorumStory").then((m) => m.QuorumStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/quorum/QuorumThumbnail").then((m) => m.QuorumThumbnail),
  sources: [
    {
      fileName: "quorum.ts",
      role: "TypeScript (quorum arithmetic and a quorum register)",
      language: "typescript",
      load: () => import("@/snippets/quorum/quorum.ts?raw"),
    },
    {
      fileName: "quorum.go",
      role: "Go (parallel write that returns at W acknowledgements)",
      language: "go",
      load: () => import("@/snippets/quorum/quorum.go?raw"),
    },
    {
      fileName: "quorum.cql",
      role: "Cassandra 5.0 keyspace with QUORUM reads and writes",
      language: "config",
      load: () => import("@/snippets/quorum/quorum.cql?raw"),
    },
  ],
};
