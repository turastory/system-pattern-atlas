import type { Pattern } from "@/entities/pattern/model/pattern";

export const trunkBasedDevelopmentPattern: Pattern = {
  slug: "trunk-based-development",
  name: "Trunk-Based Development",
  nameKo: "트렁크 기반 개발",
  aliases: [
    "TBD",
    "short-lived branches",
    "trunk",
    "branch by abstraction",
    "짧은 브랜치",
    "트렁크",
    "추상화 브랜치",
  ],
  kind: "practice",
  category: "collaboration",
  summary: "짧은 브랜치를 자주 메인에 합칩니다",
  description:
    "개발자들이 트렁크라는 한 브랜치에서 협업하는 브랜치 모델입니다. 아주 작은 팀은 트렁크에 바로 커밋하고, 큰 팀은 한 사람이 쓰고 며칠 안에 리뷰를 거쳐 합치는 짧은 기능 브랜치를 씁니다. 끝나지 않은 작업은 피처 플래그나 추상화 브랜치 뒤에 숨긴 채 합쳐, 트렁크는 언제든 운영에 나갈 수 있습니다. 릴리스는 트렁크에서 하고, 수정은 트렁크에 먼저 넣은 뒤 릴리스 브랜치로 cherry-pick합니다. 만든 Go 쇼핑 예에서 세 개발자의 5일 작업을 기능 브랜치와 트렁크로 재생해 병합마다 브랜치 나이, 갈라진 줄, 충돌을 재고, 쿠폰 장바구니의 가격을 플래그를 끈 채와 켠 채로 계산하고, 플래그 정리를 센 로컬 실행 기록과 actionlint로 확인한 GitHub Actions 브랜치 나이 검사를 함께 보여 줍니다.",
  tags: [
    "git",
    "feature flag",
    "branch by abstraction",
    "DORA",
    "GitHub Actions",
    "Go",
    "TypeScript",
  ],
  loadGuide: () =>
    import("@/entities/pattern/catalog/trunk-based-development/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/trunk-based-development/TrunkBasedDevelopmentStory").then(
      (m) => m.TrunkBasedDevelopmentStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/trunk-based-development/TrunkBasedDevelopmentThumbnail").then(
      (m) => m.TrunkBasedDevelopmentThumbnail,
    ),
  sources: [
    {
      fileName: "branches.ts",
      role: "TypeScript (branch age, lines diverged since the merge base and a summary per history; the recorded runs measured every merge with it)",
      language: "typescript",
      load: () => import("@/snippets/trunk-based-development/branches.ts?raw"),
    },
    {
      fileName: "checkout.go",
      role: "Go (a coupon behind a feature flag and a Pricer abstraction with the old and new pricing side by side; the same steps the recorded trunk history merged daily)",
      language: "go",
      load: () => import("@/snippets/trunk-based-development/checkout.go?raw"),
    },
    {
      fileName: "branch-age.yml",
      role: "GitHub Actions workflow that fails a pull request whose branch is older than 48 hours; actionlint 1.7.7 reported no findings and its run: step checked every branch of the recorded histories before it merged. Not run on GitHub",
      language: "config",
      load: () => import("@/snippets/trunk-based-development/branch-age.yml?raw"),
    },
  ],
};
