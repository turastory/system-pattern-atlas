import type { Pattern } from "@/entities/pattern/model/pattern";

export const byzantineGeneralsPattern: Pattern = {
  slug: "byzantine-generals",
  name: "Byzantine Generals Problem",
  nameKo: "비잔틴 장군 문제",
  aliases: [
    "Byzantine fault",
    "Byzantine fault tolerance",
    "BFT",
    "OM(m)",
    "비잔틴 장애",
    "비잔틴 장애 허용",
  ],
  kind: "law",
  category: "distributed-theorems",
  summary:
    "노드가 거짓 메시지를 보낼 수 있으면 구두 메시지만으로 배신 노드 m개를 견디려면 노드가 최소 3m+1개 필요합니다",
  description:
    "Lamport, Shostak, Pease의 1982년 문제입니다. 사령관이 부관들에게 명령을 보내고 일부 장군은 무엇이든 보내는 배신자일 수 있을 때, 충성스러운 부관은 모두 같은 명령을 따르고 사령관이 충성스러우면 그 명령을 따라야 합니다. 구두 메시지만 쓰면 장군의 3분의 2 넘게 충성스러울 때만 풀 수 있어 장군 셋은 배신자 하나를 견디지 못합니다. OM(m) 알고리즘은 장군 3m+1명으로 풀지만 배신자가 늘 때마다 메시지가 곱으로 늘고, 위조할 수 없는 서명 메시지를 쓰면 장군 수와 상관없이 풉니다. Raft 같은 멈춤 장애 합의는 노드 2f+1개, PBFT와 CometBFT 같은 비잔틴 장애 허용 시스템은 3f+1개나 투표력 2/3 초과가 필요합니다. go test 안에서 OM(1)과 SM(1)을 배신자의 모든 전략에 돌리고, 장군 셋의 한 번 전달 규칙을 전부 시험하고, OM(m)의 메시지를 세고, CometBFT genesis 파일과 투표 집계를 CometBFT 자체 코드로 확인한 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "CometBFT", "PBFT", "Raft", "model checking"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/byzantine-generals/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/byzantine-generals/ByzantineGeneralsStory").then(
      (m) => m.ByzantineGeneralsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/byzantine-generals/ByzantineGeneralsThumbnail").then(
      (m) => m.ByzantineGeneralsThumbnail,
    ),
  sources: [
    {
      fileName: "generals.ts",
      role: "TypeScript (OM(m) as the paper defines it, with a Liar for each traitor, the IC1 and IC2 check, enumerate() over every traitor strategy, the message count, and SM(1) with signed orders)",
      language: "typescript",
      load: () => import("@/snippets/byzantine-generals/generals.ts?raw"),
    },
    {
      fileName: "generals.go",
      role: "Go (the same OM(m) plus signed.go for SM(m) and oneround.go, which tries every pair of one-relay rules for three generals against a lying and a crashing general; the recorded lab runs them inside go test)",
      language: "go",
      load: () => import("@/snippets/byzantine-generals/generals.go?raw"),
    },
    {
      fileName: "genesis.json",
      role: "CometBFT v0.38 genesis file: 4 validators with voting power 10 each, so more than 2/3 means 3 of them and one Byzantine validator stays under 1/3; loaded by CometBFT v0.38.17's GenesisDocFromFile and used in a VoteSet tally in the recorded run",
      language: "config",
      load: () => import("@/snippets/byzantine-generals/genesis.json?raw"),
    },
  ],
};
