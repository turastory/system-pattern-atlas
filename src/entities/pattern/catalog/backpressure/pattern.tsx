import type { Pattern } from "@/entities/pattern/model/pattern";

export const backpressurePattern: Pattern = {
  slug: "backpressure",
  name: "Backpressure",
  nameKo: "배압",
  aliases: [
    "back pressure",
    "흐름 제어",
    "flow control",
    "request(n)",
    "Reactive Streams",
    "highWaterMark",
    "receive window",
    "수신 윈도",
    "pause/resume",
  ],
  kind: "concept",
  category: "flow-control",
  summary: "받는 쪽이 감당할 만큼만 보내도록 보내는 쪽의 속도를 늦춥니다",
  description:
    "소비자가 생산자보다 느릴 때 처리 한도를 생산자에게 돌려보내는 흐름 제어입니다. 버퍼가 차면 생산자를 멈추거나, 받는 쪽이 받을 양을 먼저 알려 그만큼만 보내게 합니다. 생산자를 늦출 수 없는 입구에서는 결국 버리거나 거절해야 합니다.",
  tags: ["Reactive Streams", "TCP", "Node.js", "Envoy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/backpressure/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/backpressure/BackpressureStory").then(
      (m) => m.BackpressureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/backpressure/BackpressureThumbnail").then(
      (m) => m.BackpressureThumbnail,
    ),
  sources: [
    {
      fileName: "backpressure.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/backpressure/backpressure.ts?raw"),
    },
    {
      fileName: "backpressure.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/backpressure/backpressure.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy buffer limits and HTTP/2 windows",
      language: "config",
      load: () => import("@/snippets/backpressure/envoy.yaml?raw"),
    },
  ],
};
