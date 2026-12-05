import type { Pattern } from "@/entities/pattern/model/pattern";

export const outlierDetectionPattern: Pattern = {
  slug: "outlier-detection",
  name: "Outlier Detection",
  nameKo: "이상치 감지",
  aliases: [
    "passive health check",
    "ejection",
    "consecutive_5xx",
    "failure percentage",
    "success rate",
    "max_ejection_percent",
    "base_ejection_time",
    "outlierDetection",
    "anomaly detection",
    "수동 헬스 체크",
    "퇴출",
    "이상 감지",
  ],
  kind: "pattern",
  category: "health",
  summary:
    "실제 요청의 오류와 지연을 보고 다른 호스트보다 나쁜 호스트를 부하 분산 대상에서 잠시 뺍니다",
  description:
    "로드 밸런서가 따로 묻지 않고 실제 요청의 결과를 호스트마다 셉니다. 연속 5xx나 한 interval의 실패 비율이 기준을 넘은 호스트를 정해진 시간 동안 빼고, 다시 빠질 때마다 더 오래 뺍니다. 헬스 체크를 통과하면서 요청에 실패하는 호스트와 timeout에 걸리는 느린 호스트를 잡지만, 한꺼번에 뺄 수 있는 비율에 상한이 있어 모든 호스트가 함께 실패하는 장애는 막지 못합니다. Envoy 1.36.4 앞에서 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["Envoy", "Istio", "gRPC", "AWS ALB", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/outlier-detection/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/outlier-detection/OutlierDetectionStory").then(
      (m) => m.OutlierDetectionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/outlier-detection/OutlierDetectionThumbnail").then(
      (m) => m.OutlierDetectionThumbnail,
    ),
  sources: [
    {
      fileName: "outlierDetector.ts",
      role: "TypeScript (a detector with Envoy's ejection rules)",
      language: "typescript",
      load: () => import("@/snippets/outlier-detection/outlierDetector.ts?raw"),
    },
    {
      fileName: "outlier.go",
      role: "Go (a client-side balancer that ejects failing hosts)",
      language: "go",
      load: () => import("@/snippets/outlier-detection/outlier.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy cluster config",
      language: "config",
      load: () => import("@/snippets/outlier-detection/envoy.yaml?raw"),
    },
  ],
};
