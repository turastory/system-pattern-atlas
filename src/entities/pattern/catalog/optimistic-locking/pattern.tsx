import type { Pattern } from "@/entities/pattern/model/pattern";

export const optimisticLockingPattern: Pattern = {
  slug: "optimistic-locking",
  name: "Optimistic Locking",
  nameKo: "낙관적 잠금",
  aliases: [
    "optimistic concurrency control",
    "OCC",
    "version column",
    "버전 컬럼",
    "compare-and-set",
    "CAS",
    "@Version",
    "OptimisticLockException",
    "ETag",
    "If-Match",
    "412 Precondition Failed",
    "condition expression",
  ],
  kind: "pattern",
  category: "locking",
  summary: "잠그지 않고 읽은 버전을 쓸 때 비교해, 그사이 바뀌었으면 쓰기를 실패시킵니다",
  description:
    "레코드에 버전 값을 두고, 읽을 때 받은 버전이 그대로일 때만 쓰면서 버전을 올립니다. SQL에서는 UPDATE ... WHERE id = ? AND version = ?의 바뀐 행 수가 0이면 다른 쪽이 먼저 쓴 것입니다. 진 쪽은 다시 읽고 다시 계산해 재시도합니다. 읽는 동안 잠그지 않으므로 요청을 넘나드는 수정에도 쓰고, HTTP에서는 ETag와 If-Match, DynamoDB에서는 조건식으로 같은 검사를 합니다.",
  tags: ["PostgreSQL", "MySQL", "JPA", "HTTP", "DynamoDB", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/optimistic-locking/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/optimistic-locking/OptimisticLockingDemo").then(
      (m) => m.OptimisticLockingDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/optimistic-locking/OptimisticLockingStory").then(
      (m) => m.OptimisticLockingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/optimistic-locking/OptimisticLockingThumbnail").then(
      (m) => m.OptimisticLockingThumbnail,
    ),
  sources: [
    {
      fileName: "optimisticLocking.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/optimistic-locking/optimisticLocking.ts?raw"),
    },
    {
      fileName: "etag.go",
      role: "Go (net/http, ETag and If-Match)",
      language: "go",
      load: () => import("@/snippets/optimistic-locking/etag.go?raw"),
    },
    {
      fileName: "update-item.json",
      role: "DynamoDB UpdateItem (--cli-input-json)",
      language: "config",
      load: () => import("@/snippets/optimistic-locking/update-item.json?raw"),
    },
  ],
};
