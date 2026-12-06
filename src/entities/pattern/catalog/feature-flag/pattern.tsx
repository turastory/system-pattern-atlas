import type { Pattern } from "@/entities/pattern/model/pattern";

export const featureFlagPattern: Pattern = {
  slug: "feature-flag",
  name: "Feature Flag",
  nameKo: "피처 플래그",
  aliases: [
    "feature toggle",
    "kill switch",
    "percentage rollout",
    "기능 플래그",
    "기능 토글",
    "킬 스위치",
  ],
  kind: "pattern",
  category: "release-control",
  summary: "코드는 배포하고 기능 공개는 설정으로 켜고 끕니다",
  description:
    "새 코드를 배포해 두고, 그 코드를 실행할지는 런타임 설정인 플래그로 정하는 패턴입니다. 플래그를 끄는 킬 스위치는 배포 없이 기능을 멈추고, 사용자 ID 해시로 나눈 퍼센트 롤아웃은 같은 사용자에게 늘 같은 결과를 주며 비율을 올리면 사용자를 더하기만 합니다. 서버 SDK는 규칙을 받아 프로세스 안에서 평가해 플래그 서비스가 죽어도 마지막 규칙으로 돕니다. 다 쓴 플래그는 지워야 할 재고로 남습니다.",
  tags: ["OpenFeature", "flagd", "LaunchDarkly", "Unleash", "TypeScript", "Go", "flagd JSON"],
  loadGuide: () => import("@/entities/pattern/catalog/feature-flag/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/feature-flag/FeatureFlagStory").then(
      (m) => m.FeatureFlagStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/feature-flag/FeatureFlagThumbnail").then(
      (m) => m.FeatureFlagThumbnail,
    ),
  sources: [
    {
      fileName: "flags.ts",
      role: "TypeScript (rules with targeting and a sticky percentage, a client that evaluates in memory and keeps the last rules)",
      language: "typescript",
      load: () => import("@/snippets/feature-flag/flags.ts?raw"),
    },
    {
      fileName: "flags.go",
      role: "Go (the same rules and Client; the recorded runs' service uses it)",
      language: "go",
      load: () => import("@/snippets/feature-flag/flags.go?raw"),
    },
    {
      fileName: "flags.flagd.json",
      role: "flagd v0.19 flag definition the recorded runs evaluated (targeting, fractional 20%, a disabled flag)",
      language: "config",
      load: () => import("@/snippets/feature-flag/flags.flagd.json?raw"),
    },
  ],
};
