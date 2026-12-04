import type { Pattern } from "@/entities/pattern/model/pattern";

export const twoPhaseLockingPattern: Pattern = {
  slug: "two-phase-locking",
  name: "Two-Phase Locking",
  nameKo: "2단계 잠금",
  aliases: [
    "2PL",
    "strict 2PL",
    "S2PL",
    "strict two-phase locking",
    "growing phase",
    "shrinking phase",
    "공유 잠금",
    "배타 잠금",
    "shared lock",
    "exclusive lock",
    "FOR SHARE",
    "lock point",
    "연쇄 롤백",
    "cascading abort",
  ],
  kind: "concept",
  category: "locking",
  summary:
    "트랜잭션이 잠금을 얻기만 하는 단계와 풀기만 하는 단계를 나눠 직렬화 가능성을 보장합니다",
  description:
    "한 번 잠금을 푼 트랜잭션은 더 이상 잠금을 얻지 못하게 해, 충돌하는 연산의 순서를 모든 항목에서 같게 맞춥니다. 대부분의 구현은 잠금을 커밋이나 롤백 때 한꺼번에 푸는 Strict 2PL을 씁니다. MySQL InnoDB SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT도 공유 잠금으로 읽어 커밋까지 쓰기를 막고, 서로의 잠금을 기다리면 교착으로 한쪽을 롤백합니다. PostgreSQL SERIALIZABLE은 2PL 대신 SSI를 씁니다. 이름이 비슷한 2단계 커밋(2PC)과는 다른 개념입니다.",
  tags: ["MySQL", "InnoDB", "PostgreSQL", "TypeScript", "Go", "SQL"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/two-phase-locking/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/two-phase-locking/TwoPhaseLockingStory").then(
      (m) => m.TwoPhaseLockingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/two-phase-locking/TwoPhaseLockingThumbnail").then(
      (m) => m.TwoPhaseLockingThumbnail,
    ),
  sources: [
    {
      fileName: "twoPhaseLocking.ts",
      role: "TypeScript (lock table with the two phase rule)",
      language: "typescript",
      load: () => import("@/snippets/two-phase-locking/twoPhaseLocking.ts?raw"),
    },
    {
      fileName: "two_phase_locking.go",
      role: "Go (lock table with the two phase rule)",
      language: "go",
      load: () => import("@/snippets/two-phase-locking/two_phase_locking.go?raw"),
    },
    {
      fileName: "two_phase_locking.sql",
      role: "MySQL 8.4 (SERIALIZABLE and performance_schema.data_locks)",
      language: "config",
      load: () => import("@/snippets/two-phase-locking/two_phase_locking.sql?raw"),
    },
  ],
};
