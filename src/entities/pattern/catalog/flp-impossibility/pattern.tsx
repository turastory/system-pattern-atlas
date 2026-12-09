import type { Pattern } from "@/entities/pattern/model/pattern";

export const flpImpossibilityPattern: Pattern = {
  slug: "flp-impossibility",
  name: "FLP Impossibility",
  nameKo: "FLP 불가능성",
  aliases: ["FLP", "FLP result", "Fischer Lynch Paterson", "FLP 정리", "합의 불가능성"],
  kind: "law",
  category: "distributed-theorems",
  summary:
    "메시지 지연에 상한이 없는 비동기 시스템에서는 프로세스 하나만 멈출 수 있어도 항상 끝나는 결정적 합의 프로토콜이 없습니다",
  description:
    "Fischer, Lynch, Paterson의 1985년 결과입니다. 프로세스 속도와 메시지 지연에 상한이 없고, 타임아웃을 걸 시계가 없고, 멈춘 프로세스와 느린 프로세스를 구분할 수 없으면, 프로세스 하나만 멈출 수 있어도 모든 합의 프로토콜에 결정하지 않는 실행이 있습니다. 안전성을 지킬 수 없다거나 실무에서 풀 수 없다는 뜻은 아닙니다. Paxos와 Raft는 두 값을 결정하지 않으면서 진행을 타임아웃과 리더 선출로 얻고, 무작위 프로토콜은 확률 1로 끝납니다. go test 안에서 3 프로세스 모델을 전부 탐색하고, 증명의 스케줄러로 120단계 동안 결정을 막고, 동전과 안정화 뒤 타임아웃을 비교하고, etcd의 타이밍 설정을 etcd 자체 로더로 검증한 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "etcd", "Paxos", "Raft", "model checking"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/flp-impossibility/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/flp-impossibility/FlpImpossibilityStory").then(
      (m) => m.FlpImpossibilityStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/flp-impossibility/FlpImpossibilityThumbnail").then(
      (m) => m.FlpImpossibilityThumbnail,
    ),
  sources: [
    {
      fileName: "consensus.ts",
      role: "TypeScript (the three-process vote with keep, coordinator and coin rules, the scheduler's choices as events, and explore(), which tries every schedule and reports valence, agreement and the longest undecided run; it explores the same graph as the Go model)",
      language: "typescript",
      load: () => import("@/snippets/flp-impossibility/consensus.ts?raw"),
    },
    {
      fileName: "consensus.go",
      role: "Go (the same model plus explore.go and adversary.go: the scheduler that keeps every configuration bivalent and a split scheduler for the coin rule; the recorded lab runs them inside go test)",
      language: "go",
      load: () => import("@/snippets/flp-impossibility/consensus.go?raw"),
    },
    {
      fileName: "etcd.conf.yml",
      role: "etcd v3.6 member config: heartbeat-interval 100 and election-timeout 1000, the timing Raft needs to make progress; loaded and validated by etcd v3.6.6's embed package in the recorded run",
      language: "config",
      load: () => import("@/snippets/flp-impossibility/etcd.conf.yml?raw"),
    },
  ],
};
