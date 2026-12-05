import type { Pattern } from "@/entities/pattern/model/pattern";

export const heartbeatPattern: Pattern = {
  slug: "heartbeat",
  name: "Heartbeat",
  nameKo: "하트비트",
  aliases: [
    "failure detector",
    "phi accrual failure detector",
    "φ accrual",
    "keepalive",
    "liveness signal",
    "phi_convict_threshold",
    "acceptable-heartbeat-pause",
    "실패 감지기",
    "장애 감지",
    "생존 신호",
  ],
  kind: "pattern",
  category: "health",
  summary: "주기적으로 살아 있다는 신호를 보내 끊기면 장애로 봅니다",
  description:
    "감시받는 쪽이 정해진 간격으로 하트비트를 보내고, 받는 쪽은 신호가 끊긴 시간으로 장애를 추정합니다. 타임아웃이 짧으면 빨리 감지하지만 살아 있는 노드를 잘못 의심하는 일이 늘고, 길면 오탐이 줄지만 감지가 늦습니다. 받는 쪽은 멈춘 프로세스와 죽은 프로세스를 구별하지 못합니다. φ accrual 실패 감지기는 최근 도착 간격의 분포로 의심 수준을 계산해 경로마다 기다리는 시간을 맞춥니다. SIGKILL, SIGSTOP, tc netem으로 기록한 하트비트를 장면으로 보여 줍니다.",
  tags: ["Akka", "Cassandra", "Kubernetes", "etcd", "Raft", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/heartbeat/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/heartbeat/HeartbeatStory").then((m) => m.HeartbeatStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/heartbeat/HeartbeatThumbnail").then(
      (m) => m.HeartbeatThumbnail,
    ),
  sources: [
    {
      fileName: "heartbeat.ts",
      role: "TypeScript (timeout and φ accrual detectors)",
      language: "typescript",
      load: () => import("@/snippets/heartbeat/heartbeat.ts?raw"),
    },
    {
      fileName: "heartbeat.go",
      role: "Go (timeout and φ accrual detectors)",
      language: "go",
      load: () => import("@/snippets/heartbeat/heartbeat.go?raw"),
    },
    {
      fileName: "akka-cluster.conf",
      role: "Akka Cluster config",
      language: "config",
      load: () => import("@/snippets/heartbeat/akka-cluster.conf?raw"),
    },
  ],
};
