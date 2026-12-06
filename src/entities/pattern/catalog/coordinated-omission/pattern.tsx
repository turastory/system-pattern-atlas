import type { Pattern } from "@/entities/pattern/model/pattern";

export const coordinatedOmissionPattern: Pattern = {
  slug: "coordinated-omission",
  name: "Coordinated Omission",
  nameKo: "조정된 누락",
  aliases: [
    "CO",
    "closed loop",
    "open loop",
    "closed model",
    "open model",
    "wrk2",
    "HdrHistogram",
    "닫힌 루프",
    "열린 루프",
    "측정 누락",
  ],
  kind: "concept",
  category: "reading-metrics",
  summary: "부하 도구가 느린 응답을 기다리느라 요청을 덜 보내 느린 구간의 지연이 측정에서 빠집니다",
  description:
    "응답을 받은 뒤에야 다음 요청을 보내는 부하 도구는 서비스가 멈추면 함께 멈춥니다. 멈춘 동안 보냈어야 할 요청은 보내지 않으므로 측정에는 루프마다 느린 기록 한 건만 남고, 높은 백분위 지연이 실제보다 훨씬 낮게 나옵니다. 정해진 일정대로 요청을 보내고 지연을 보냈어야 할 시각부터 재면 이 누락을 피할 수 있습니다. 이미 잰 결과는 기대 간격으로 빠진 표본을 채워 보정합니다.",
  tags: ["wrk2", "HdrHistogram", "k6", "YCSB", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/coordinated-omission/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/coordinated-omission/CoordinatedOmissionStory").then(
      (m) => m.CoordinatedOmissionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/coordinated-omission/CoordinatedOmissionThumbnail").then(
      (m) => m.CoordinatedOmissionThumbnail,
    ),
  sources: [
    {
      fileName: "omission.ts",
      role: "TypeScript (what closed and open loops record from a service that pauses, and HdrHistogram's expected-interval correction; the page's scenes run it)",
      language: "typescript",
      load: () => import("@/snippets/coordinated-omission/omission.ts?raw"),
    },
    {
      fileName: "openloop.go",
      role: "Go (a constant-rate load generator that measures from the intended send time)",
      language: "go",
      load: () => import("@/snippets/coordinated-omission/openloop.go?raw"),
    },
    {
      fileName: "open-vs-closed.k6.js",
      role: "k6 script that offers the same rate as a closed model (constant-vus) and an open model (constant-arrival-rate); run with k6 v2.4.0 in the recorded run",
      language: "config",
      load: () => import("@/snippets/coordinated-omission/open-vs-closed.k6.js?raw"),
    },
  ],
};
