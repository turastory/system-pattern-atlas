import type { Pattern } from "@/entities/pattern/model/pattern";

export const paxosPattern: Pattern = {
  slug: "paxos",
  name: "Paxos",
  nameKo: "팍소스",
  aliases: [
    "Multi-Paxos",
    "Basic Paxos",
    "single-decree Paxos",
    "멀티 팍소스",
    "prepare/promise",
    "accept",
    "proposer",
    "acceptor",
    "제안자",
    "수락자",
    "lightweight transaction",
  ],
  kind: "concept",
  category: "consensus",
  summary: "제안자와 수락자가 두 단계 투표로 과반이 하나의 값에 합의하게 하는 알고리즘",
  description:
    "여러 프로세스가 제안한 값 가운데 하나만 선택되게 하는 합의 알고리즘입니다. 제안자는 번호를 붙인 prepare로 수락자 과반의 약속을 받고, accept로 값을 받아들이게 합니다. 약속 응답에 이미 받아들여진 제안이 있으면 그중 번호가 가장 큰 제안의 값을 다시 제안해야 하므로, 한번 선택된 값은 바뀌지 않습니다. 제안자 둘이 번호를 번갈아 올리면 아무 값도 선택되지 않을 수 있어 제안자 하나를 리더로 뽑고, 명령을 이어서 정할 때는 리더가 1단계를 한 번만 하는 Multi-Paxos를 씁니다.",
  tags: ["Chubby", "Spanner", "Cassandra", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/paxos/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/paxos/PaxosStory").then((m) => m.PaxosStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/paxos/PaxosThumbnail").then((m) => m.PaxosThumbnail),
  sources: [
    {
      fileName: "paxos.ts",
      role: "TypeScript (acceptor, proposer and the value rule)",
      language: "typescript",
      load: () => import("@/snippets/paxos/paxos.ts?raw"),
    },
    {
      fileName: "paxos.go",
      role: "Go (the acceptor the recorded runs served over HTTP)",
      language: "go",
      load: () => import("@/snippets/paxos/paxos.go?raw"),
    },
    {
      fileName: "lwt.cql",
      role: "Cassandra 5.0 lightweight transactions (Paxos per partition)",
      language: "config",
      load: () => import("@/snippets/paxos/lwt.cql?raw"),
    },
  ],
};
