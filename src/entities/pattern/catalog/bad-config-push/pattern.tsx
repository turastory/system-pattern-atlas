import type { Pattern } from "@/entities/pattern/model/pattern";

export const badConfigPushPattern: Pattern = {
  slug: "bad-config-push",
  name: "Bad Configuration Push",
  nameKo: "잘못된 설정 배포",
  aliases: [
    "config rollout",
    "global config change",
    "설정 배포 장애",
    "last known good",
    "staged rollout",
  ],
  kind: "failure",
  category: "partial",
  summary: "잘못된 설정이 한 번에 전체로 퍼져 모든 곳이 같이 멈춥니다",
  description:
    "설정, 정책, 규칙 같은 데이터는 코드 배포와 다른 경로로 나가는 경우가 많고, Cloudflare WAF 규칙처럼 그 경로가 더 빠르고 검사가 적은 경우가 있습니다. 잘못된 값이 모든 서버에 한 번에 적용되면 같은 값을 받은 서버가 함께 실패합니다. 서버가 새 설정을 검사해 거부하고 마지막 정상 설정을 유지하는 것, 일부 서버부터 단계적으로 넓히는 것, 헬스 지표로 배포를 자동으로 멈추고 되돌리는 것이 피해 범위를 줄입니다.",
  tags: ["AWS AppConfig", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/bad-config-push/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/bad-config-push/BadConfigPushStory").then(
      (m) => m.BadConfigPushStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/bad-config-push/BadConfigPushThumbnail").then(
      (m) => m.BadConfigPushThumbnail,
    ),
  sources: [
    {
      fileName: "configPush.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/bad-config-push/configPush.ts?raw"),
    },
    {
      fileName: "configpush.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/bad-config-push/configpush.go?raw"),
    },
    {
      fileName: "appconfig-deployment-strategy.json",
      role: "AWS AppConfig deployment strategy",
      language: "config",
      load: () => import("@/snippets/bad-config-push/appconfig-deployment-strategy.json?raw"),
    },
  ],
};
