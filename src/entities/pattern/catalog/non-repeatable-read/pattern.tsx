import type { Pattern } from "@/entities/pattern/model/pattern";

export const nonRepeatableReadPattern: Pattern = {
  slug: "non-repeatable-read",
  name: "Non-Repeatable Read",
  nameKo: "반복 불가능한 읽기",
  aliases: [
    "fuzzy read",
    "nonrepeatable read",
    "P2",
    "A2",
    "FOR SHARE",
    "could not serialize access due to concurrent update",
    "퍼지 리드",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "같은 행을 두 번 읽었는데 그사이 다른 트랜잭션의 커밋으로 값이 바뀌거나 행이 사라집니다",
  description:
    "한 트랜잭션이 읽은 행을 다른 트랜잭션이 고치거나 지우고 커밋해, 다시 읽은 값이 처음과 다릅니다. READ COMMITTED에서는 PostgreSQL과 MySQL InnoDB 모두 허용합니다. REPEATABLE READ의 일반 SELECT는 두 DB 모두 스냅샷을 읽어 막지만, InnoDB의 FOR UPDATE는 최신 값을 읽고 PostgreSQL은 같은 경우를 직렬화 오류로 되돌립니다. 읽은 행을 FOR SHARE로 잠그면 쓰기가 커밋까지 기다립니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/non-repeatable-read/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/non-repeatable-read/NonRepeatableReadStory").then(
      (m) => m.NonRepeatableReadStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/non-repeatable-read/NonRepeatableReadThumbnail").then(
      (m) => m.NonRepeatableReadThumbnail,
    ),
  sources: [
    {
      fileName: "nonRepeatableRead.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/non-repeatable-read/nonRepeatableRead.ts?raw"),
    },
    {
      fileName: "non_repeatable_read.go",
      role: "Go (database/sql, MySQL)",
      language: "go",
      load: () => import("@/snippets/non-repeatable-read/non_repeatable_read.go?raw"),
    },
    {
      fileName: "checkout.sql",
      role: "PostgreSQL (PL/pgSQL)",
      language: "config",
      load: () => import("@/snippets/non-repeatable-read/checkout.sql?raw"),
    },
  ],
};
