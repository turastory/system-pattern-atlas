import type { Pattern } from "@/entities/pattern/model/pattern";

export const conwaysLawPattern: Pattern = {
  slug: "conways-law",
  name: "Conway's Law",
  nameKo: "콘웨이의 법칙",
  aliases: [
    "Conway's law",
    "콘웨이 법칙",
    "mirroring hypothesis",
    "미러링 가설",
    "Inverse Conway Maneuver",
    "역 콘웨이 전략",
    "How Do Committees Invent?",
  ],
  kind: "law",
  category: "org-laws",
  summary: "시스템 구조는 그것을 만든 조직의 소통 구조를 닮습니다",
  description:
    "Melvin Conway가 1968년에 편 논증입니다. 두 하위 시스템이 통신하면 그것을 설계한 그룹들이 인터페이스를 합의했어야 하므로, 시스템의 구조는 설계자들의 소통 구조에 대응합니다. 층으로 나눈 팀은 층 구조를, 비즈니스 역량으로 나눈 팀은 도메인별 구조를 만들기 쉽고, 어느 팀 쌍도 이야기하지 않는 설계는 잘 만들어지지 않습니다. 법칙이 말하는 것은 조직도가 아니라 실제 소통 경로이고, 조직을 바꾼다고 기존 시스템이 저절로 바뀌지는 않습니다. 시드로 정한 Go 모델에서 같은 기능 요청 300개를 층 팀, 도메인 팀, 채팅 경로를 더한 도메인 팀, 한 팀, 개편하는 조직이 만들게 하고, 팀 사이 넘김, 공개 인터페이스, 우회, 전파 비용을 잰 로컬 실행 기록과 hmarr/codeowners로 확인한 CODEOWNERS를 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "CODEOWNERS", "Team topology"],
  loadGuide: () => import("@/entities/pattern/catalog/conways-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/conways-law/ConwaysLawStory").then((m) => m.ConwaysLawStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/conways-law/ConwaysLawThumbnail").then(
      (m) => m.ConwaysLawThumbnail,
    ),
  sources: [
    {
      fileName: "conway.ts",
      role: "TypeScript (CODEOWNERS rules to teams, dependencies sorted into inside one team, between teams with a channel and between teams without one, and MacCormack et al.'s propagation cost; the page recomputes the recorded runs' cost with it)",
      language: "typescript",
      load: () => import("@/snippets/conways-law/conway.ts?raw"),
    },
    {
      fileName: "conway.go",
      role: "Go (the same check; the recorded model computes its propagation cost and channel check with it)",
      language: "go",
      load: () => import("@/snippets/conways-law/conway.go?raw"),
    },
    {
      fileName: "CODEOWNERS",
      role: "GitHub CODEOWNERS giving each domain, screen to table, to one team; resolved with hmarr/codeowners 1.2.1 on the nine directories of the recorded runs",
      language: "config",
      load: () => import("@/snippets/conways-law/CODEOWNERS?raw"),
    },
  ],
};
