import type { Pattern } from "@/entities/pattern/model/pattern";

export const gossipProtocolPattern: Pattern = {
  slug: "gossip-protocol",
  name: "Gossip Protocol",
  nameKo: "가십 프로토콜",
  aliases: [
    "SWIM",
    "epidemic protocol",
    "membership",
    "memberlist",
    "Serf",
    "anti-entropy",
    "rumor mongering",
    "Lifeguard",
    "감염식 전파",
    "멤버십",
    "안티 엔트로피",
  ],
  kind: "concept",
  category: "health",
  summary: "노드가 임의의 이웃과 상태를 주고받아 멤버십과 장애 정보를 클러스터 전체에 퍼뜨립니다",
  description:
    "모든 노드가 모두에게 하트비트를 보내면 메시지가 노드 수의 제곱으로 늘어납니다. 가십에서는 소식을 들은 노드가 임의의 몇 노드에게 다시 전하고, 갱신은 노드 수의 로그에 비례하는 시간에 퍼집니다. SWIM은 주기마다 임의의 노드 하나를 ping하고, 답이 없으면 다른 노드에게 대신 확인을 부탁하며, 죽었다고 선언하기 전에 의심 상태를 거쳐 반박할 시간을 줍니다. hashicorp/memberlist로 기록한 전파, 손실, 장애 감지를 장면으로 보여 줍니다.",
  tags: ["SWIM", "memberlist", "Consul", "Serf", "Cassandra", "Amazon S3", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/gossip-protocol/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/gossip-protocol/GossipStory").then((m) => m.GossipStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/gossip-protocol/GossipThumbnail").then(
      (m) => m.GossipThumbnail,
    ),
  sources: [
    {
      fileName: "swim.ts",
      role: "TypeScript (SWIM membership rules)",
      language: "typescript",
      load: () => import("@/snippets/gossip-protocol/swim.ts?raw"),
    },
    {
      fileName: "swim.go",
      role: "Go (SWIM membership rules)",
      language: "go",
      load: () => import("@/snippets/gossip-protocol/swim.go?raw"),
    },
    {
      fileName: "consul.hcl",
      role: "Consul gossip config",
      language: "config",
      load: () => import("@/snippets/gossip-protocol/consul.hcl?raw"),
    },
  ],
};
