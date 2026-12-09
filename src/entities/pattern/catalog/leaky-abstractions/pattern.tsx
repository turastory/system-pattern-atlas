import type { Pattern } from "@/entities/pattern/model/pattern";

export const leakyAbstractionsPattern: Pattern = {
  slug: "leaky-abstractions",
  name: "Law of Leaky Abstractions",
  nameKo: "새는 추상화의 법칙",
  aliases: [
    "leaky abstraction",
    "Spolsky's law",
    "law of leaky abstractions",
    "새는 추상화",
    "추상화 누수",
    "스폴스키의 법칙",
  ],
  kind: "law",
  category: "org-laws",
  summary: "사소하지 않은 추상화는 어느 정도 아래 구현의 세부를 드러냅니다",
  description:
    "Joel Spolsky가 2002년에 쓴 법칙으로, 사소하지 않은 모든 추상화는 어느 정도 샌다는 내용입니다. TCP는 신뢰할 수 없는 IP 위에 믿을 수 있는 스트림을 주지만 잃어버린 패킷은 지연으로, 끊긴 케이블은 연결 실패로 드러나고, 배열을 읽는 순서나 논리적으로 같은 SQL 질의 하나가 비용을 몇 배씩 바꿉니다. 손실 링크 위 신뢰 스트림의 시드 고정 모델과, 다른 작업과 함께 쓴 머신 한 대의 로컬 실행(행렬 하나를 행과 열 순서로 더하는 Go 벤치마크, 같은 행을 돌려주는 두 질의의 SQLite 실행 계획)으로 새는 곳을 수치로 보여 줍니다.",
  tags: ["Go", "TypeScript", "SQLite", "TCP"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/leaky-abstractions/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/leaky-abstractions/LeakyAbstractionsStory").then(
      (m) => m.LeakyAbstractionsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/leaky-abstractions/LeakyAbstractionsThumbnail").then(
      (m) => m.LeakyAbstractionsThumbnail,
    ),
  sources: [
    {
      fileName: "reliableStream.ts",
      role: "TypeScript (a reliable, ordered stream over a lossy link with retransmission; the story's stream chapters run it)",
      language: "typescript",
      load: () => import("@/snippets/leaky-abstractions/reliableStream.ts?raw"),
    },
    {
      fileName: "traverse.go",
      role: "Go (one matrix summed along rows and down columns; the recorded benchmark ran it)",
      language: "go",
      load: () => import("@/snippets/leaky-abstractions/traverse.go?raw"),
    },
    {
      fileName: "plan.sql",
      role: "SQL for SQLite: the same lookup with and without a usable index; plan.test.ts checks both plans with SQLite 3.53.4 (node:sqlite)",
      language: "config",
      load: () => import("@/snippets/leaky-abstractions/plan.sql?raw"),
    },
  ],
};
