import type { Pattern } from "@/entities/pattern/model/pattern";

export const continuousDeliveryPattern: Pattern = {
  slug: "continuous-delivery",
  name: "Continuous Delivery",
  nameKo: "지속적 전달",
  aliases: [
    "CD",
    "continuous deployment",
    "deployment pipeline",
    "지속적 배포",
    "배포 파이프라인",
    "build once",
  ],
  kind: "practice",
  category: "release-control",
  summary:
    "언제든 운영에 배포할 수 있는 상태를 유지하고 파이프라인으로 배포를 버튼 하나로 만듭니다",
  description:
    "소프트웨어를 언제든 운영에 내보낼 수 있는 상태로 유지하는 개발 방식입니다. 모든 변경은 같은 배포 파이프라인을 지나며, 빌드, 테스트, 스테이지 배포, 스모크 테스트를 통과한 결과물만 운영에 올라갑니다. 결과물은 한 번만 빌드하고 그 파일을 단계마다 그대로 옮겨, 운영에서 도는 것이 테스트한 것과 같게 합니다. 변경을 작게 자주 내보낼수록 실패한 릴리스에서 원인을 찾기 쉽고 되돌릴 범위가 작습니다. 운영 배포를 사람이 버튼으로 정하면 지속적 전달, 통과한 변경이 모두 자동으로 나가면 지속적 배포라고 부릅니다.",
  tags: [
    "deployment pipeline",
    "DORA",
    "git bisect",
    "GitHub Actions",
    "Go",
    "TypeScript",
    "nginx",
  ],
  loadGuide: () =>
    import("@/entities/pattern/catalog/continuous-delivery/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/continuous-delivery/ContinuousDeliveryStory").then(
      (m) => m.ContinuousDeliveryStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/continuous-delivery/ContinuousDeliveryThumbnail").then(
      (m) => m.ContinuousDeliveryThumbnail,
    ),
  sources: [
    {
      fileName: "delivery.ts",
      role: "TypeScript (where a pipeline run stopped, change lead time, bisect steps and a delivery summary; the recorded runs were summarized with it)",
      language: "typescript",
      load: () => import("@/snippets/continuous-delivery/delivery.ts?raw"),
    },
    {
      fileName: "promote.go",
      role: "Go (promote only the artifact with the digest the build recorded, then smoke test; the recorded pipeline deployed with it)",
      language: "go",
      load: () => import("@/snippets/continuous-delivery/promote.go?raw"),
    },
    {
      fileName: "pipeline.yml",
      role: "GitHub Actions workflow that builds once and promotes the same artifact; actionlint 1.7.12 reported no findings. Not run on GitHub: the self-hosted runners, /srv paths and example.com hosts are placeholders",
      language: "config",
      load: () => import("@/snippets/continuous-delivery/pipeline.yml?raw"),
    },
  ],
};
