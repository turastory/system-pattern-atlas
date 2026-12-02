import type { Pattern } from "@/entities/pattern/model/pattern";

export const deadlinePropagationPattern: Pattern = {
  slug: "deadline-propagation",
  name: "Deadline Propagation",
  nameKo: "데드라인 전파",
  aliases: [
    "deadline",
    "context deadline",
    "grpc deadline",
    "기한 전파",
    "grpc-timeout",
    "DEADLINE_EXCEEDED",
    "context.WithDeadline",
    "x-envoy-expected-rq-timeout-ms",
    "respect_expected_rq_timeout",
  ],
  kind: "pattern",
  category: "timeout",
  summary: "처음 요청의 남은 시간을 하위 호출까지 넘겨 의미 없는 작업을 멈춥니다",
  description:
    "첫 서비스가 요청 전체의 기한을 정하고, 하위 서비스를 부를 때마다 그때까지 남은 시간을 함께 보냅니다. 받는 쪽은 그 시간을 자기 시계로 데드라인으로 바꾸고, 기한이 지난 요청은 처리하지 않고 버리며 진행 중인 작업도 멈춥니다. 절대 시각이 아니라 남은 시간을 보내므로 서버 사이 시계 차이에 흔들리지 않습니다.",
  tags: ["gRPC", "Envoy", "TypeScript", "Go", "context"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/deadline-propagation/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/deadline-propagation/DeadlinePropagationDemo").then(
      (m) => m.DeadlinePropagationDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/deadline-propagation/DeadlinePropagationStory").then(
      (m) => m.DeadlinePropagationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/deadline-propagation/DeadlinePropagationThumbnail").then(
      (m) => m.DeadlinePropagationThumbnail,
    ),
  sources: [
    {
      fileName: "deadline.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/deadline-propagation/deadline.ts?raw"),
    },
    {
      fileName: "deadline.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/deadline-propagation/deadline.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy",
      language: "config",
      load: () => import("@/snippets/deadline-propagation/envoy.yaml?raw"),
    },
  ],
};
