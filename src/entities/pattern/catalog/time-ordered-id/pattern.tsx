import type { Pattern } from "@/entities/pattern/model/pattern";

export const timeOrderedIdPattern: Pattern = {
  slug: "time-ordered-id",
  name: "Time-Ordered ID",
  nameKo: "시간순 ID",
  aliases: [
    "UUIDv7",
    "Snowflake ID",
    "ULID",
    "k-sortable ID",
    "k-sorted",
    "uuidv7()",
    "RFC 9562",
    "시간순 UUID",
    "정렬 가능한 ID",
  ],
  kind: "concept",
  category: "time-order",
  summary: "앞자리에 생성 시각을 넣어 여러 노드에서 따로 만든 ID도 대략 시간순으로 정렬됩니다",
  description:
    "ID의 앞자리에 만든 시각을 넣어, 정렬하면 만든 순서가 되게 하는 ID입니다. UUIDv7은 앞 48비트에 Unix 밀리초 시각을, Twitter의 Snowflake는 41비트 밀리초 시각 뒤에 머신 ID와 시퀀스를 넣습니다. 노드끼리 묻지 않고 만들 수 있고, 새 키가 B-트리 인덱스 끝에 모여 무작위 UUIDv4보다 인덱스가 작고 촘촘합니다. 같은 밀리초 안의 순서는 카운터 같은 장치가 있어야 지켜지고, 노드 사이 순서는 시계가 맞는 만큼만 맞습니다. PostgreSQL 18은 uuidv7() 함수를 기본으로 제공합니다.",
  tags: ["PostgreSQL", "RFC 9562", "Snowflake", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/time-ordered-id/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/time-ordered-id/TimeOrderedIdStory").then(
      (m) => m.TimeOrderedIdStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/time-ordered-id/TimeOrderedIdThumbnail").then(
      (m) => m.TimeOrderedIdThumbnail,
    ),
  sources: [
    {
      fileName: "timeOrderedId.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/time-ordered-id/timeOrderedId.ts?raw"),
    },
    {
      fileName: "uuidv7.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/time-ordered-id/uuidv7.go?raw"),
    },
    {
      fileName: "uuidv7.sql",
      role: "PostgreSQL 18 SQL",
      language: "config",
      load: () => import("@/snippets/time-ordered-id/uuidv7.sql?raw"),
    },
  ],
};
