import type { Pattern } from "@/entities/pattern/model/pattern";

export const continuousIntegrationPattern: Pattern = {
  slug: "continuous-integration",
  name: "Continuous Integration",
  nameKo: "지속적 통합",
  aliases: [
    "CI",
    "integration build",
    "mainline integration",
    "merge queue",
    "통합 빌드",
    "메인 브랜치 통합",
  ],
  kind: "practice",
  category: "collaboration",
  summary: "모두가 하루에 한 번 이상 메인에 합치고 합칠 때마다 자동 빌드와 테스트로 확인합니다",
  description:
    "팀의 각 사람이 적어도 하루에 한 번 동료의 변경과 함께 자기 변경을 메인에 합치고, 합칠 때마다 합친 코드를 빌드하고 테스트하는 통합 빌드를 돌리는 개발 방식입니다. Kent Beck이 1990년대 익스트림 프로그래밍의 일부로 발전시켰습니다. 적은 작업을 자주 합치면 텍스트 충돌이 작게 유지되고, git이 깔끔하게 합친 의미 충돌은 통합 빌드가 찾습니다. 자체 테스트 코드를 전제로 합니다. 만든 Go 쇼핑 모듈에서 네 개발자의 5일 작업을 매일 합칠 때와 일주일 뒤 합칠 때로 재생해, 충돌한 줄과 깨진 빌드를 찾은 날을 센 로컬 실행 기록과 actionlint로 확인한 GitHub Actions 워크플로를 함께 보여 줍니다.",
  tags: ["XP", "git", "GitHub Actions", "merge queue", "Go", "TypeScript"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/continuous-integration/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/continuous-integration/ContinuousIntegrationStory").then(
      (m) => m.ContinuousIntegrationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/continuous-integration/ContinuousIntegrationThumbnail").then(
      (m) => m.ContinuousIntegrationThumbnail,
    ),
  sources: [
    {
      fileName: "conflicts.ts",
      role: "TypeScript (count the conflict hunks and lines git left in a merged file; the recorded git histories were counted with it)",
      language: "typescript",
      load: () => import("@/snippets/continuous-integration/conflicts.ts?raw"),
    },
    {
      fileName: "gate.go",
      role: "Go (run the workflow's steps in order on the merged code and stop at the first failure; every recorded merge was built with it)",
      language: "go",
      load: () => import("@/snippets/continuous-integration/gate.go?raw"),
    },
    {
      fileName: "ci.yml",
      role: "GitHub Actions workflow that vets, builds and tests on pushes to main, pull requests and merge queue groups (a newer run on the same ref cancels the older one); actionlint 1.7.7 reported no findings and its run steps built every recorded merge locally. Not run on GitHub",
      language: "config",
      load: () => import("@/snippets/continuous-integration/ci.yml?raw"),
    },
  ],
};
