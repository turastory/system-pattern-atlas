import type { Pattern } from "@/entities/pattern/model/pattern";

export const blueGreenPattern: Pattern = {
  slug: "blue-green",
  name: "Blue-Green Deployment",
  nameKo: "블루-그린 배포",
  aliases: ["blue/green", "blue-green", "블루그린", "red/black", "zero-downtime deployment"],
  kind: "pattern",
  category: "deploy-strategy",
  summary: "새 환경을 따로 띄운 뒤 트래픽을 한 번에 옮깁니다",
  description:
    "최대한 같은 운영 환경 두 벌(blue와 green)을 두고, 한쪽만 트래픽을 받게 하는 배포 방식입니다. 새 버전은 쉬는 쪽에 올려 확인하고, 라우터나 로드 밸런서를 바꿔 모든 요청을 한 번에 옮깁니다. 옛 환경을 남겨 두면 라우터만 되돌려 롤백할 수 있습니다. 전환 순간에 옛 환경에서 돌던 요청은 드레이닝으로 끝내야 하고, DNS로 바꾸면 DNS 레코드를 캐시하는 클라이언트의 일부 세션이 옛 환경에 남을 수 있습니다. 두 환경이 DB를 함께 쓰므로 스키마는 두 버전이 모두 읽을 수 있게 바꿔야 합니다.",
  tags: [
    "nginx",
    "Argo Rollouts",
    "AWS CodeDeploy",
    "Go",
    "TypeScript",
    "PostgreSQL",
    "nginx.conf",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/blue-green/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/blue-green/BlueGreenStory").then((m) => m.BlueGreenStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/blue-green/BlueGreenThumbnail").then(
      (m) => m.BlueGreenThumbnail,
    ),
  sources: [
    {
      fileName: "bluegreen.ts",
      role: "TypeScript (the switch as an edit of nginx.conf, and when the old environment may stop; the recorded runs rendered every switch with it)",
      language: "typescript",
      load: () => import("@/snippets/blue-green/bluegreen.ts?raw"),
    },
    {
      fileName: "server.go",
      role: "Go (the app both environments run: version header and a graceful drain with http.Server.Shutdown; ran in bg-blue and bg-green)",
      language: "go",
      load: () => import("@/snippets/blue-green/server.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx config the recorded runs checked with nginx -t and switched with reload",
      language: "config",
      load: () => import("@/snippets/blue-green/nginx.conf?raw"),
    },
  ],
};
