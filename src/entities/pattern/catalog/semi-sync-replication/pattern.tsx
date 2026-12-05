import type { Pattern } from "@/entities/pattern/model/pattern";

export const semiSyncReplicationPattern: Pattern = {
  slug: "semi-sync-replication",
  name: "Semi-Synchronous Replication",
  nameKo: "반동기 복제",
  aliases: [
    "semisync",
    "semi-synchronous",
    "AFTER_SYNC",
    "AFTER_COMMIT",
    "rpl_semi_sync_source_timeout",
    "synchronous_commit",
    "synchronous_standby_names",
    "동기 복제",
    "lossless semisync",
  ],
  kind: "concept",
  category: "replication",
  summary: "복제본 하나 이상이 받았다고 답할 때까지 커밋 응답을 늦춥니다",
  description:
    "source가 커밋을 클라이언트에 돌려주기 전에 복제본이 트랜잭션을 받았다는 확인을 기다리는 복제 방식입니다. source가 죽어도 응답한 커밋이 복제본 하나 이상에 있어 장애 조치 때 유실을 막습니다. MySQL은 확인을 기다리는 위치(AFTER_SYNC, AFTER_COMMIT)와 확인 수, 시간 초과를 정하고, 시간이 지나면 비동기 복제로 내려갑니다. PostgreSQL 동기 복제는 synchronous_commit으로 기다릴 단계를 고르고 시간 초과 없이 기다립니다. 커밋마다 복제본까지의 왕복 시간이 들고, 복제본이 받았음만 확인할 뿐 적용은 기다리지 않습니다.",
  tags: ["MySQL", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/semi-sync-replication/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/semi-sync-replication/SemiSyncStory").then(
      (m) => m.SemiSyncStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/semi-sync-replication/SemiSyncThumbnail").then(
      (m) => m.SemiSyncThumbnail,
    ),
  sources: [
    {
      fileName: "semiSync.ts",
      role: "TypeScript (wait rule and status check)",
      language: "typescript",
      load: () => import("@/snippets/semi-sync-replication/semiSync.ts?raw"),
    },
    {
      fileName: "semi_sync.go",
      role: "Go (wait rule and status check)",
      language: "go",
      load: () => import("@/snippets/semi-sync-replication/semi_sync.go?raw"),
    },
    {
      fileName: "source.cnf",
      role: "MySQL 8.4 source (my.cnf)",
      language: "config",
      load: () => import("@/snippets/semi-sync-replication/source.cnf?raw"),
    },
  ],
};
