import type { Pattern } from "@/entities/pattern/model/pattern";

export const pacelcPattern: Pattern = {
  slug: "pacelc",
  name: "PACELC",
  nameKo: "PACELC",
  aliases: [
    "PACELC theorem",
    "PACELC 정리",
    "PA/EL",
    "PC/EC",
    "consistency latency tradeoff",
    "일관성 지연 맞바꿈",
    "pass-elk",
  ],
  kind: "law",
  category: "distributed-theorems",
  summary: "분할 중에는 가용성과 일관성 사이에서, 분할이 없을 때는 지연과 일관성 사이에서 고릅니다",
  description:
    "Abadi가 2012년에 CAP을 고쳐 쓴 표현으로, 복제된 시스템이 분할(P)이 있으면 가용성(A)과 일관성(C)을, 그렇지 않으면(E) 지연(L)과 일관성(C)을 어떻게 맞바꾸는지 묻습니다. CAP은 분할 중에만 제약을 두지만, 데이터를 복제하는 순간 평소 운영에서도 지연과 일관성의 맞바꿈이 생기고 WAN에서는 더 커집니다. Abadi는 기본 설정의 Dynamo, Cassandra, Riak을 PA/EL, PNUTS를 PC/EL로 분류했고, MySQL Group Replication은 group_replication_consistency로 이 선택을 정합니다. go test 안에서 세 지역의 리더와 팔로워 둘을 정해 둔 WAN 지연으로 재현해, 비동기 복제, 리더 읽기, 동기 복제, R + W > N의 쓰기와 읽기 지연, 옛 값 읽기를 잰 로컬 실행 기록과, mysqld 8.0.34로 검사한 설정을 함께 보여 줍니다.",
  tags: ["MySQL Group Replication", "DynamoDB", "PNUTS", "Go", "TypeScript"],
  loadGuide: () => import("@/entities/pattern/catalog/pacelc/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/pacelc/PacelcStory").then((m) => m.PacelcStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/pacelc/PacelcThumbnail").then((m) => m.PacelcThumbnail),
  sources: [
    {
      fileName: "pacelc.ts",
      role: "TypeScript (a leader and followers in different regions with no partition: acks sets how many followers must apply a write before it is acknowledged, readFrom which replicas a read asks; a read is stale when it misses an acknowledged write; the story's scenes and the replay of the recorded runs use it)",
      language: "typescript",
      load: () => import("@/snippets/pacelc/pacelc.ts?raw"),
    },
    {
      fileName: "pacelc.go",
      role: "Go (the same store; the recorded lab replays 100 writes and 2,000 reads on it inside go test with jittered WAN delays, for five acks and read settings)",
      language: "go",
      load: () => import("@/snippets/pacelc/pacelc.go?raw"),
    },
    {
      fileName: "group-replication-consistency.cnf",
      role: "MySQL 8.0 Group Replication: group_replication_consistency = AFTER, writes wait until every member has applied them, with a per-session BEFORE; passed mysqld 8.0.34 --validate-config in the recorded run",
      language: "config",
      load: () => import("@/snippets/pacelc/group-replication-consistency.cnf?raw"),
    },
  ],
};
