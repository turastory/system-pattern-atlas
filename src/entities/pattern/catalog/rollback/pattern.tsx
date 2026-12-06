import type { Pattern } from "@/entities/pattern/model/pattern";

export const rollbackPattern: Pattern = {
  slug: "rollback",
  name: "Rollback",
  nameKo: "롤백",
  aliases: ["roll back", "revert", "rollout undo", "되돌리기", "roll forward", "롤포워드"],
  kind: "pattern",
  category: "release-control",
  summary: "문제가 생기면 고치기 전에 직전 버전으로 되돌립니다",
  description:
    "새 릴리스에 문제가 생기면 원인을 고치기 전에 직전 버전으로 되돌려 피해부터 멈추는 일입니다. 직전 버전을 다시 배포하거나, 아직 떠 있는 옛 환경으로 트래픽을 옮기거나, 문제 기능의 플래그를 끄는 방법이 있고 멈추는 데 걸리는 시간이 크게 다릅니다. 되돌리려면 직전 아티팩트가 남아 있어야 하고, 직전 버전이 새 버전이 쓴 데이터와 스키마를 읽을 수 있어야 합니다. 그럴 수 없으면 고친 새 버전을 내보내는 롤포워드만 남습니다.",
  tags: ["Kubernetes", "k3s", "PostgreSQL", "dbmate", "Go", "TypeScript", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/rollback/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/rollback/RollbackStory").then((m) => m.RollbackStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/rollback/RollbackThumbnail").then(
      (m) => m.RollbackThumbnail,
    ),
  sources: [
    {
      fileName: "rollback.ts",
      role: "TypeScript (which way to undo a release, fastest first, and when only rolling forward is left; the recorded runs logged its choice for each case)",
      language: "typescript",
      load: () => import("@/snippets/rollback/rollback.ts?raw"),
    },
    {
      fileName: "orders.go",
      role: "Go (which statuses each release reads and writes, the rollback safety check, and a kill switch polled from a file; every Pod in the recorded runs ran it)",
      language: "go",
      load: () => import("@/snippets/rollback/orders.go?raw"),
    },
    {
      fileName: "migration.sql",
      role: "dbmate migration the recorded runs ran on PostgreSQL 17.12 with psql: the down section cannot undo the up section",
      language: "config",
      load: () => import("@/snippets/rollback/migration.sql?raw"),
    },
  ],
};
