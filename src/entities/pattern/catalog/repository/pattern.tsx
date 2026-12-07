import type { Pattern } from "@/entities/pattern/model/pattern";

export const repositoryPattern: Pattern = {
  slug: "repository",
  name: "Repository",
  nameKo: "리포지토리",
  aliases: [
    "repository pattern",
    "collection-like interface",
    "in-memory repository",
    "generic repository",
    "aggregate repository",
    "리포지토리 패턴",
    "저장소 패턴",
    "제네릭 리포지토리",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "도메인 객체를 컬렉션처럼 다루는 인터페이스 뒤에 저장소 접근을 숨깁니다",
  description:
    "도메인 코드는 리포지토리에 도메인에서 의미 있는 기준으로 애그리거트를 달라고 하고, 컬렉션에 넣고 빼듯 저장하며, SQL은 보지 않습니다. 구현 하나는 DB와 이야기하고, 테스트용 페이크는 객체를 메모리에 둡니다. 스키마가 바뀌면 호출하는 곳 대신 리포지토리를 고치고, 그 대가로 보내는 쿼리의 모양을 감출 수 있는 층이 하나 생깁니다. 작은 Node와 SQLite lab에서 컬럼 이름 변경으로 바뀐 파일을 세고, DB를 막고 도메인 테스트를 돌리고, 한 화면을 제네릭 리포지토리와 화면에 맞춘 메서드로 읽은 쿼리 로그를 남긴 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["DDD", "PoEAA", "SQLite", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/repository/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/repository/RepositoryStory").then((m) => m.RepositoryStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/repository/RepositoryThumbnail").then(
      (m) => m.RepositoryThumbnail,
    ),
  sources: [
    {
      fileName: "customerRepository.ts",
      role: "TypeScript (repository interfaces, a node:sqlite implementation, an in-memory fake and domain code that uses either)",
      language: "typescript",
      load: () => import("@/snippets/repository/customerRepository.ts?raw"),
    },
    {
      fileName: "repository.go",
      role: "Go (a database/sql repository, an in-memory fake, and one ByIDs call for a page instead of one per order)",
      language: "go",
      load: () => import("@/snippets/repository/repository.go?raw"),
    },
    {
      fileName: "schema.sql",
      role: "SQL schema behind the SQL repositories, with the index the screen-shaped query reads; applied to SQLite 3.53.4 in the recorded run",
      language: "config",
      load: () => import("@/snippets/repository/schema.sql?raw"),
    },
  ],
};
