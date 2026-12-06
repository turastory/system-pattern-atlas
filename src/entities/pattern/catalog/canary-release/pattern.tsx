import type { Pattern } from "@/entities/pattern/model/pattern";

export const canaryReleasePattern: Pattern = {
  slug: "canary-release",
  name: "Canary Release",
  nameKo: "카나리 배포",
  aliases: [
    "canary",
    "canary deployment",
    "canarying",
    "카나리",
    "canary analysis",
    "progressive delivery",
  ],
  kind: "pattern",
  category: "deploy-strategy",
  summary: "일부 트래픽에만 새 버전을 보내 지표를 보고 넓힙니다",
  description:
    "새 버전을 사용자나 트래픽의 작은 일부에만 먼저 보내고, 오류율과 지연 같은 지표가 기준 안에 있으면 비율을 넓히고 넘으면 되돌리는 배포 방식입니다. 같은 사용자를 늘 같은 버전으로 보내려면 사용자 ID 같은 키의 해시로 나눕니다. 판단은 카나리가 받은 요청을 표본으로 하므로, 비율이 작으면 거치는 사용자는 줄지만 판단이 느리고 우연에 흔들립니다. 두 버전이 함께 돌므로 DB 스키마는 두 버전을 모두 지원해야 합니다.",
  tags: [
    "nginx",
    "split_clients",
    "Argo Rollouts",
    "Kayenta",
    "AWS CodeDeploy",
    "Go",
    "TypeScript",
    "nginx.conf",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/canary-release/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/canary-release/CanaryReleaseStory").then(
      (m) => m.CanaryReleaseStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/canary-release/CanaryReleaseThumbnail").then(
      (m) => m.CanaryReleaseThumbnail,
    ),
  sources: [
    {
      fileName: "split.ts",
      role: "TypeScript (which users get the canary, computed like nginx split_clients; agrees with nginx on the recorded users, and rendered every share the runs used)",
      language: "typescript",
      load: () => import("@/snippets/canary-release/split.ts?raw"),
    },
    {
      fileName: "check.go",
      role: "Go (the automated check: wait for a minimum sample, then roll back on error rate or p99; the recorded runs' controller ran it)",
      language: "go",
      load: () => import("@/snippets/canary-release/check.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx config the recorded runs checked with nginx -t and split users with",
      language: "config",
      load: () => import("@/snippets/canary-release/nginx.conf?raw"),
    },
  ],
};
