import type { Pattern } from "@/entities/pattern/model/pattern";

export const onlineDdlPattern: Pattern = {
  slug: "online-ddl",
  name: "Online DDL",
  nameKo: "온라인 DDL",
  aliases: [
    "online schema change",
    "gh-ost",
    "pt-online-schema-change",
    "ALGORITHM=INSTANT",
    "ALGORITHM=INPLACE",
    "LOCK=NONE",
    "CREATE INDEX CONCURRENTLY",
    "shadow table",
    "무중단 스키마 변경",
  ],
  kind: "pattern",
  category: "schema-change",
  summary: "테이블을 잠그지 않거나 짧게만 잠그고 구조를 바꿉니다",
  description:
    "서비스 중인 테이블의 구조를 읽기와 쓰기를 막지 않고 바꾸는 방법입니다. MySQL InnoDB는 메타데이터만 바꾸는 ALGORITHM=INSTANT, 테이블을 복사하지 않고 제자리에서 바꾸는 ALGORITHM=INPLACE와 LOCK=NONE을 지원하고, 둘 다 안 되면 쓰기를 막고 테이블을 복사합니다(ALGORITHM=COPY). PostgreSQL은 CREATE INDEX CONCURRENTLY로 쓰기를 막지 않고 인덱스를 만듭니다. 테이블을 다시 만들어야 하는 변경은 gh-ost나 pt-online-schema-change가 그림자 테이블에 행을 나눠 복사하고 변경을 따라 적용한 뒤 이름을 바꿔 교체합니다. 어느 방법이든 시작이나 끝에 배타 잠금을 잠깐 잡으므로 긴 트랜잭션이 있으면 기다립니다.",
  tags: [
    "MySQL",
    "InnoDB",
    "PostgreSQL",
    "gh-ost",
    "pt-online-schema-change",
    "TypeScript",
    "Go",
    "SQL",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/online-ddl/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/online-ddl/OnlineDdlStory").then((m) => m.OnlineDdlStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/online-ddl/OnlineDdlThumbnail").then(
      (m) => m.OnlineDdlThumbnail,
    ),
  sources: [
    {
      fileName: "onlineAlter.ts",
      role: "TypeScript (mysql2)",
      language: "typescript",
      load: () => import("@/snippets/online-ddl/onlineAlter.ts?raw"),
    },
    {
      fileName: "online_ddl.go",
      role: "Go (database/sql, PostgreSQL)",
      language: "go",
      load: () => import("@/snippets/online-ddl/online_ddl.go?raw"),
    },
    {
      fileName: "migration.sql",
      role: "MySQL (migration with ALGORITHM and LOCK)",
      language: "config",
      load: () => import("@/snippets/online-ddl/migration.sql?raw"),
    },
  ],
};
