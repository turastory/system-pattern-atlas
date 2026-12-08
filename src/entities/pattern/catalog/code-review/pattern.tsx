import type { Pattern } from "@/entities/pattern/model/pattern";

export const codeReviewPattern: Pattern = {
  slug: "code-review",
  name: "Code Review",
  nameKo: "코드 리뷰",
  aliases: [
    "pull request review",
    "CL review",
    "CODEOWNERS",
    "small CLs",
    "LGTM",
    "PR 리뷰",
    "코드 소유자",
    "작은 변경",
  ],
  kind: "practice",
  category: "collaboration",
  summary: "작성자가 아닌 사람이 변경을 합치기 전에 읽고 검토합니다",
  description:
    "작성자가 아닌 사람이 변경을 합치기 전에 읽어, 코드베이스의 건강을 시간이 지나도 지키고 지식을 팀에 퍼뜨리는 실천입니다. 리뷰는 스스로 완결된 작은 변경에서 잘 됩니다. GitHub에서는 CODEOWNERS가 바뀐 경로마다 소유자에게 리뷰를 요청하고, 규칙 세트가 병합 전에 그 승인을 요구하며, 기계적인 확인은 지속적 통합이 맡습니다. 만든 Go 저장소에서 환불 기능 하나를 큰 PR 하나와 쌓아 올린 작은 PR 다섯으로 보내, PR마다의 크기, hmarr/codeowners가 요청한 소유 팀, 모든 head의 go test, GitHub가 공개한 OpenAPI 스키마로 검사한 규칙 세트를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["CODEOWNERS", "GitHub rulesets", "Go", "TypeScript"],
  loadGuide: () => import("@/entities/pattern/catalog/code-review/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/code-review/CodeReviewStory").then((m) => m.CodeReviewStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/code-review/CodeReviewThumbnail").then(
      (m) => m.CodeReviewThumbnail,
    ),
  sources: [
    {
      fileName: "review.ts",
      role: "TypeScript (who a pull request requests review from under CODEOWNERS, last match wins, and a model of the pull_request rule that blocks a merge; it matches hmarr/codeowners on every recorded file)",
      language: "typescript",
      load: () => import("@/snippets/code-review/review.ts?raw"),
    },
    {
      fileName: "diffsize.go",
      role: "Go (size a pull request from git diff --numstat against a team's line limits; the test reads the recorded big pull request)",
      language: "go",
      load: () => import("@/snippets/code-review/diffsize.go?raw"),
    },
    {
      fileName: "CODEOWNERS",
      role: ".github/CODEOWNERS of the recorded repository: a default owner and one team per directory; parsed with hmarr/codeowners 1.2.1",
      language: "config",
      load: () => import("@/snippets/code-review/CODEOWNERS?raw"),
    },
  ],
};
