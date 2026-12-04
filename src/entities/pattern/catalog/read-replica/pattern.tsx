import type { Pattern } from "@/entities/pattern/model/pattern";

export const readReplicaPattern: Pattern = {
  slug: "read-replica",
  name: "Read Replica",
  nameKo: "읽기 복제본",
  aliases: [
    "read scaling",
    "read/write splitting",
    "read-write split",
    "replica routing",
    "reader endpoint",
    "hot standby",
    "target_session_attrs",
    "load_balance_hosts",
    "max_replication_lag",
    "pg_promote",
    "읽기 분산",
    "읽기 쓰기 분리",
    "레플리카",
  ],
  kind: "pattern",
  category: "replication",
  summary: "읽기를 복제본으로 나눠 리더의 부하를 줄입니다",
  description:
    "프라이머리의 변경을 비동기로 받아 재생하는 읽기 전용 사본을 두고, 쓰기는 프라이머리로, 옛 값이어도 되는 읽기는 복제본으로 보냅니다. 복제 지연만큼 옛 값을 읽으므로 라우터가 지연이 한도를 넘은 복제본을 빼고(GitLab, ProxySQL), 쓸 복제본이 없으면 프라이머리에서 읽습니다. 프라이머리가 죽으면 복제본을 승격하지만 비동기 복제본은 받지 못한 커밋을 잃습니다. 복제본마다 모든 쓰기를 재생하므로 쓰기는 나눠지지 않습니다. PostgreSQL 17.12로 기록한 라우팅과 장애 조치 실행을 장면으로 보여 줍니다.",
  tags: [
    "PostgreSQL",
    "MySQL",
    "Amazon RDS",
    "Amazon Aurora",
    "GitLab",
    "ProxySQL",
    "TypeScript",
    "Go",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/read-replica/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/read-replica/ReadReplicaStory").then(
      (m) => m.ReadReplicaStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/read-replica/ReadReplicaThumbnail").then(
      (m) => m.ReadReplicaThumbnail,
    ),
  sources: [
    {
      fileName: "readReplica.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/read-replica/readReplica.ts?raw"),
    },
    {
      fileName: "read_replica.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/read-replica/read_replica.go?raw"),
    },
    {
      fileName: "read-replica.env",
      role: "libpq connection strings (PostgreSQL 16+)",
      language: "config",
      load: () => import("@/snippets/read-replica/read-replica.env?raw"),
    },
  ],
};
