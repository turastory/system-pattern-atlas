import type { Pattern } from "@/entities/pattern/model/pattern";

export const gitflowPattern: Pattern = {
  slug: "gitflow",
  name: "Git Flow",
  nameKo: "깃 플로",
  aliases: [
    "git-flow",
    "gitflow",
    "release branch",
    "hotfix branch",
    "develop branch",
    "릴리스 브랜치",
    "핫픽스 브랜치",
    "develop 브랜치",
  ],
  kind: "practice",
  category: "collaboration",
  summary: "develop과 기능, 릴리스, 핫픽스 브랜치를 따로 두고 버전 단위로 내보냅니다",
  description:
    "Vincent Driessen이 2010년에 제안한 브랜치 모델입니다. main은 언제나 운영에 나갈 수 있는 코드를 담고 main에 합칠 때마다 태그를 단 릴리스가 되며, develop에는 다음 릴리스의 작업이 모입니다. 기능 브랜치는 develop에서 갈라져 --no-ff로 돌아가고, 릴리스 브랜치는 develop에서 갈라져 버그 수정과 릴리스 준비만 받은 뒤 main과 develop에 합치고, 핫픽스 브랜치는 main에서 갈라져 main과 develop에 합칩니다. 명시적으로 버전을 매기거나 여러 버전을 함께 지원하는 소프트웨어에 맞고, Driessen은 지속적으로 전달하는 웹 앱에는 더 단순한 흐름을 권합니다. 만든 Go 쇼핑 예에서 같은 작업을 git-flow, 핫픽스를 develop에 합치지 않은 git-flow, 트렁크로 1.0.0, 1.0.1, 1.1.0까지 내보내 git 명령과 충돌을 세고, 릴리스 병합 충돌을 릴리스 쪽으로 풀었을 때 1.1.0에서 버그가 돌아오는 모습을 보인 로컬 실행 기록과 actionlint로 확인한 GitHub Actions 릴리스 검사를 함께 보여 줍니다.",
  tags: ["git", "release branch", "hotfix", "GitHub Actions", "Go", "TypeScript"],
  loadGuide: () => import("@/entities/pattern/catalog/gitflow/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/gitflow/GitflowStory").then((m) => m.GitflowStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/gitflow/GitflowThumbnail").then((m) => m.GitflowThumbnail),
  sources: [
    {
      fileName: "gitflow.ts",
      role: "TypeScript (the git commands of feature, release and hotfix branches as Driessen's post lists them, the trunk equivalent, and a count by kind; the recorded runs executed these plans)",
      language: "typescript",
      load: () => import("@/snippets/gitflow/gitflow.ts?raw"),
    },
    {
      fileName: "guard.go",
      role: "Go (for every release tag, the commits a branch is missing; its test builds a git history where a hotfix reached main but not develop)",
      language: "go",
      load: () => import("@/snippets/gitflow/guard.go?raw"),
    },
    {
      fileName: "release-guard.yml",
      role: "GitHub Actions workflow that fails a push to develop or a release branch missing a released commit; actionlint 1.7.7 reported no findings and its run: step checked release-1.1.0 of the recorded histories. Not run on GitHub",
      language: "config",
      load: () => import("@/snippets/gitflow/release-guard.yml?raw"),
    },
  ],
};
