import type { Pattern } from "@/entities/pattern/model/pattern";

export const replicationLagPattern: Pattern = {
  slug: "replication-lag",
  name: "Replication Lag",
  nameKo: "복제 지연",
  aliases: [
    "replica lag",
    "seconds behind source",
    "Seconds_Behind_Source",
    "Seconds_Behind_Master",
    "replay_lag",
    "pg_stat_replication",
    "hot_standby_feedback",
    "max_standby_streaming_delay",
    "replica_parallel_workers",
    "ReplicaLag",
    "복제 랙",
    "레플리카 지연",
  ],
  kind: "concept",
  category: "replication",
  summary: "리더에 커밋된 변경이 복제본에 늦게 반영돼 복제본에서 옛 값을 읽습니다",
  description:
    "프라이머리에 커밋된 변경이 비동기 복제본에서 보이기까지 걸리는 시간입니다. PostgreSQL은 pg_stat_replication의 write_lag, flush_lag, replay_lag로, MySQL은 Seconds_Behind_Source로 보여 주지만, 둘 다 쓰기가 멈추거나 적용할 것이 없을 때의 값이 직관과 다릅니다. 큰 트랜잭션(MySQL은 커밋 뒤에야 복제본이 적용을 시작), 복제본의 긴 쿼리와 VACUUM의 충돌(PostgreSQL max_standby_streaming_delay, hot_standby_feedback), 한 스레드 적용(MySQL replica_parallel_workers)이 지연을 키웁니다. PostgreSQL 17.12와 MySQL 8.4.13으로 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["PostgreSQL", "MySQL", "Amazon RDS", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/replication-lag/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/replication-lag/ReplicationLagStory").then(
      (m) => m.ReplicationLagStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/replication-lag/ReplicationLagThumbnail").then(
      (m) => m.ReplicationLagThumbnail,
    ),
  sources: [
    {
      fileName: "replicationLag.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/replication-lag/replicationLag.ts?raw"),
    },
    {
      fileName: "replication_lag.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/replication-lag/replication_lag.go?raw"),
    },
    {
      fileName: "replication_lag.sql",
      role: "SQL (PostgreSQL 17, MySQL 8.4)",
      language: "config",
      load: () => import("@/snippets/replication-lag/replication_lag.sql?raw"),
    },
  ],
};
