import type { Pattern } from "@/entities/pattern/model/pattern";

export const clockSkewPattern: Pattern = {
  slug: "clock-skew",
  name: "Clock Skew",
  nameKo: "시계 오차",
  aliases: [
    "clock drift",
    "time skew",
    "시계 드리프트",
    "leap second",
    "윤초",
    "last write wins",
    "LWW",
    "monotonic clock",
    "단조 시계",
    "TrueTime",
  ],
  kind: "failure",
  category: "data-state",
  summary: "서버마다 시계가 달라 시각 기준 정렬이나 만료 판단이 틀어집니다",
  description:
    "서버 시계는 빠르기가 조금씩 달라 벌어지고, NTP 동기화나 윤초 처리 때문에 갑자기 뒤로 가기도 합니다. 다른 노드의 시계 값으로 마지막 쓰기를 고르면 늦은 시계로 나중에 쓴 값이 오류 없이 버려집니다. 만료와 리스를 벽시계로 판단하면 키가 일찍 사라지거나 옛 리더가 만료를 모른 채 계속 씁니다. 경과 시간은 단조 시계로 재고, 노드 사이 순서는 논리 시계나 오차 상한만큼 기다리는 방식으로 정합니다.",
  tags: ["PostgreSQL", "Redis", "Spanner", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/clock-skew/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/clock-skew/ClockSkewStory").then((m) => m.ClockSkewStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/clock-skew/ClockSkewThumbnail").then(
      (m) => m.ClockSkewThumbnail,
    ),
  sources: [
    {
      fileName: "clockSkew.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/clock-skew/clockSkew.ts?raw"),
    },
    {
      fileName: "clockskew.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/clock-skew/clockskew.go?raw"),
    },
    {
      fileName: "lww_register.sql",
      role: "PostgreSQL SQL",
      language: "config",
      load: () => import("@/snippets/clock-skew/lww_register.sql?raw"),
    },
  ],
};
