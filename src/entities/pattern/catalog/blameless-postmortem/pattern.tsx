import type { Pattern } from "@/entities/pattern/model/pattern";

export const blamelessPostmortemPattern: Pattern = {
  slug: "blameless-postmortem",
  name: "Blameless Postmortem",
  nameKo: "비난 없는 회고",
  aliases: [
    "postmortem",
    "post-mortem",
    "incident review",
    "postmortem culture",
    "just culture",
    "포스트모템",
    "장애 회고",
    "사후 검토",
  ],
  kind: "practice",
  category: "learn",
  summary: "사람이 아니라 시스템과 과정에서 원인을 찾는 회고",
  description:
    "장애가 끝난 뒤 장애와 그 영향, 대응, 원인, 재발을 막을 후속 조치를 글로 남기는 회고입니다. 어떤 사람이나 팀도 탓하지 않고, 관련된 모두가 가진 정보로 옳은 일을 했다고 가정한 채 장애에 함께 작용한 시스템과 과정의 조건을 찾습니다. 탓할까 두려우면 사람들이 자세한 내용을 말하지 않아 같은 장애가 되풀이되기 때문입니다. 액션 아이템마다 담당자, 우선순위, 추적 버그를 두고 닫힐 때까지 추적합니다. Google SRE와 Etsy가 이 방식을 공개적으로 설명했고, Google SRE 책은 비난 없는 문화가 의료와 항공 분야에서 나왔다고 적습니다.",
  tags: ["Google SRE", "Etsy", "Just Culture", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/blameless-postmortem/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/blameless-postmortem/BlamelessPostmortemStory").then(
      (m) => m.BlamelessPostmortemStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/blameless-postmortem/BlamelessPostmortemThumbnail").then(
      (m) => m.BlamelessPostmortemThumbnail,
    ),
  sources: [
    {
      fileName: "postmortem.ts",
      role: "TypeScript (impact from an access log, a check for the write-up mistakes of the Google SRE workbook's bad postmortem, Markdown rendering, and the week-by-week follow-up model the scenes run)",
      language: "typescript",
      load: () => import("@/snippets/blameless-postmortem/postmortem.ts?raw"),
    },
    {
      fileName: "tracker.go",
      role: "Go (an action item tracker that refuses items without an owner, priority or bug, lists overdue items by priority, and checks for a P0 or P1 item)",
      language: "go",
      load: () => import("@/snippets/blameless-postmortem/tracker.go?raw"),
    },
    {
      fileName: "postmortem.example.md",
      role: "Markdown (the postmortem the recorded run's script wrote from its logs with postmortem.ts: impact, timeline, contributing factors, action items with owners and priorities)",
      language: "config",
      load: () => import("@/snippets/blameless-postmortem/postmortem.example.md?raw"),
    },
  ],
};
