import type { Pattern } from "@/entities/pattern/model/pattern";

export const consistentHashingPattern: Pattern = {
  slug: "consistent-hashing",
  name: "Consistent Hashing",
  nameKo: "일관 해싱",
  aliases: [
    "hash ring",
    "해시 링",
    "ketama",
    "virtual nodes",
    "vnodes",
    "가상 노드",
    "jump consistent hash",
    "bounded loads",
  ],
  kind: "concept",
  category: "partitioning",
  summary: "노드와 키를 링에 놓아 노드가 늘거나 줄어도 일부 키만 옮깁니다",
  description:
    "해시 값의 범위를 링으로 보고 노드와 키를 그 위에 놓아, 키를 시계 방향으로 처음 만나는 노드에 맡기는 방식입니다. hash(key) mod N은 노드 수가 바뀌면 대부분의 키를 다른 노드로 보내지만, 링에서는 새 노드가 자기 바로 앞 구간의 키만 가져갑니다. 노드마다 점이 하나면 맡는 구간이 고르지 않아 Dynamo와 Cassandra는 노드마다 여러 점(가상 노드, token)을 둡니다. 키 수를 고르게 나눌 뿐 인기 키의 요청은 한 노드로 가므로, 부하 상한 같은 보완이 따로 필요합니다.",
  tags: ["Dynamo", "Cassandra", "nginx", "HAProxy", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/consistent-hashing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/consistent-hashing/ConsistentHashingStory").then(
      (m) => m.ConsistentHashingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/consistent-hashing/ConsistentHashingThumbnail").then(
      (m) => m.ConsistentHashingThumbnail,
    ),
  sources: [
    {
      fileName: "ring.ts",
      role: "TypeScript (mod N, a hash ring with virtual nodes, jump hash and bounded loads; the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/consistent-hashing/ring.ts?raw"),
    },
    {
      fileName: "ring.go",
      role: "Go (the same ring and jump hash, giving the same nodes as ring.ts)",
      language: "go",
      load: () => import("@/snippets/consistent-hashing/ring.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 upstream with hash $arg_key consistent, the file the recorded runs started nginx with",
      language: "config",
      load: () => import("@/snippets/consistent-hashing/nginx.conf?raw"),
    },
  ],
};
