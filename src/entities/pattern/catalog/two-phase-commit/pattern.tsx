import type { Pattern } from "@/entities/pattern/model/pattern";

export const twoPhaseCommitPattern: Pattern = {
  slug: "two-phase-commit",
  name: "Two-Phase Commit",
  nameKo: "2단계 커밋",
  aliases: [
    "2PC",
    "XA",
    "XA transaction",
    "XA 트랜잭션",
    "prepare commit",
    "PREPARE TRANSACTION",
    "COMMIT PREPARED",
    "max_prepared_transactions",
    "in-doubt transaction",
    "인다우트 트랜잭션",
    "분산 트랜잭션",
  ],
  kind: "pattern",
  category: "distributed-tx",
  summary: "모든 참여자가 준비됐다고 답한 뒤에만 함께 커밋합니다",
  description:
    "코디네이터가 모든 참여자에게 준비를 요청하고, 참여자는 변경을 디스크에 남긴 채 잠금을 쥐고 투표합니다. 모두 찬성하면 코디네이터는 커밋 결정을 로그에 쓴 뒤 커밋을 보내고, 하나라도 반대하면 모두 롤백합니다. 준비를 마친 참여자는 혼자 결정할 수 없어, 코디네이터가 결정을 알리기 전에 죽으면 잠금을 쥔 채 기다립니다.",
  tags: ["PostgreSQL", "MySQL XA", "Google Spanner", "Apache Kafka", "Citus", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/two-phase-commit/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/two-phase-commit/TwoPhaseCommitDemo").then(
      (m) => m.TwoPhaseCommitDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/two-phase-commit/TwoPhaseCommitStory").then(
      (m) => m.TwoPhaseCommitStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/two-phase-commit/TwoPhaseCommitThumbnail").then(
      (m) => m.TwoPhaseCommitThumbnail,
    ),
  sources: [
    {
      fileName: "twoPhaseCommit.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/two-phase-commit/twoPhaseCommit.ts?raw"),
    },
    {
      fileName: "twophasecommit.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/two-phase-commit/twophasecommit.go?raw"),
    },
    {
      fileName: "two_phase_commit.sql",
      role: "PostgreSQL (max_prepared_transactions, PREPARE TRANSACTION)",
      language: "config",
      load: () => import("@/snippets/two-phase-commit/two_phase_commit.sql?raw"),
    },
  ],
};
