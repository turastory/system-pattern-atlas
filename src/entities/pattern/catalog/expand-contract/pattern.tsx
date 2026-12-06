import type { Pattern } from "@/entities/pattern/model/pattern";

export const expandContractPattern: Pattern = {
  slug: "expand-contract",
  name: "Expand and Contract",
  nameKo: "확장 후 축소",
  aliases: [
    "parallel change",
    "expand/contract migration",
    "expand and contract",
    "병행 변경",
    "zero-downtime column rename",
    "dual write column",
    "backfill",
    "백필",
  ],
  kind: "pattern",
  category: "migration",
  summary: "새 구조를 먼저 더하고 옮긴 뒤 옛 구조를 지워 배포 중에도 두 버전이 함께 돕니다",
  description:
    "하위 호환되지 않는 변경을 확장, 이전, 축소 세 단계로 나눠, 배포 중에 함께 도는 옛 버전과 새 버전이 모두 동작하게 하는 패턴입니다. 컬럼 이름을 바꾸려면 새 컬럼을 더하고 두 컬럼에 함께 쓰며 기존 행을 백필하고, 읽기를 새 컬럼으로 옮긴 뒤, 아무도 옛 컬럼을 쓰지 않을 때 지웁니다. 단계 사이에는 직전 버전으로 되돌릴 수 있지만, 한 번의 변경이 마이그레이션 여러 번과 앱 배포 여러 번으로 늘어납니다.",
  tags: [
    "PostgreSQL",
    "Stripe",
    "GitLab",
    "strong_migrations",
    "Kubernetes",
    "TypeScript",
    "Go",
    "SQL",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/expand-contract/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/expand-contract/ExpandContractStory").then(
      (m) => m.ExpandContractStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/expand-contract/ExpandContractThumbnail").then(
      (m) => m.ExpandContractThumbnail,
    ),
  sources: [
    {
      fileName: "expandContract.ts",
      role: "TypeScript (which columns each app version reads and writes, which schema each can run on, and the backfill batches; the recorded runs sent their traffic with it)",
      language: "typescript",
      load: () => import("@/snippets/expand-contract/expandContract.ts?raw"),
    },
    {
      fileName: "backfill.go",
      role: "Go (a batched backfill with database/sql: one transaction per id range, a pause between batches)",
      language: "go",
      load: () => import("@/snippets/expand-contract/backfill.go?raw"),
    },
    {
      fileName: "rename-column.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (expand, batched backfill, contract)",
      language: "config",
      load: () => import("@/snippets/expand-contract/rename-column.sql?raw"),
    },
  ],
};
