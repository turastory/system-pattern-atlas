import type { Pattern } from "@/entities/pattern/model/pattern";

export const raftPattern: Pattern = {
  slug: "raft",
  name: "Raft",
  nameKo: "래프트",
  aliases: [
    "raft consensus",
    "Raft 합의",
    "term",
    "election timeout",
    "선거 타임아웃",
    "AppendEntries",
    "RequestVote",
    "commit index",
    "커밋 인덱스",
    "Log Matching",
    "joint consensus",
    "learner",
  ],
  kind: "concept",
  category: "consensus",
  summary: "리더 선출과 로그 복제로 과반수 합의를 이루는 알고리즘",
  description:
    "리더 하나가 모든 쓰기를 받아 로그에 붙이고 팔로워에 복제해, 과반에 저장되면 커밋하는 합의 알고리즘입니다. 리더의 하트비트가 끊기면 팔로워가 무작위 선거 타임아웃 뒤 term을 올려 선거를 시작합니다. 팔로워의 로그는 새 리더의 로그에 맞춰 덮어쓰고, 로그가 뒤처진 후보에게는 표를 주지 않아 커밋된 항목을 지킵니다. 멤버를 바꿀 때는 새 멤버를 투표하지 않는 상태로 먼저 붙여 따라잡게 합니다.",
  tags: ["etcd", "CockroachDB", "Kafka", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/raft/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/raft/RaftStory").then((m) => m.RaftStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/raft/RaftThumbnail").then((m) => m.RaftThumbnail),
  sources: [
    {
      fileName: "raft.ts",
      role: "TypeScript (vote, consistency check and commit index)",
      language: "typescript",
      load: () => import("@/snippets/raft/raft.ts?raw"),
    },
    {
      fileName: "raft.go",
      role: "Go (the same rules)",
      language: "go",
      load: () => import("@/snippets/raft/raft.go?raw"),
    },
    {
      fileName: "etcd-learner.conf.yml",
      role: "etcd v3.6 config of a member joining as a learner",
      language: "config",
      load: () => import("@/snippets/raft/etcd-learner.conf.yml?raw"),
    },
  ],
};
