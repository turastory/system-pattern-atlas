import type { Pattern } from "@/entities/pattern/model/pattern";

export const slidingWindowPattern: Pattern = {
  slug: "sliding-window",
  name: "Sliding Window Rate Limit",
  nameKo: "슬라이딩 윈도",
  aliases: [
    "슬라이딩 윈도 로그",
    "슬라이딩 윈도 카운터",
    "sliding window log",
    "sliding window counter",
    "fixed window",
    "고정 윈도",
    "rolling window",
    "sorted set",
    "ZREMRANGEBYSCORE",
  ],
  kind: "concept",
  category: "flow-control",
  summary: "고정 창 경계에서 요청이 두 배로 몰리는 문제를 직전 창 가중치로 줄입니다",
  description:
    "시계에 맞춘 고정 창 대신, 지금부터 창 길이만큼 거슬러 올라간 범위의 요청을 셉니다. 슬라이딩 윈도 로그는 요청 시각을 모두 남겨 정확하지만 메모리가 한도에 비례해 늘어납니다. 슬라이딩 윈도 카운터는 직전 창의 수에 아직 겹치는 비율을 곱해 현재 창의 수에 더하는 근사로, 키마다 숫자 두 개만 둡니다.",
  tags: ["Redis", "Cloudflare", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/sliding-window/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/sliding-window/SlidingWindowStory").then(
      (m) => m.SlidingWindowStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/sliding-window/SlidingWindowThumbnail").then(
      (m) => m.SlidingWindowThumbnail,
    ),
  sources: [
    {
      fileName: "slidingWindow.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/sliding-window/slidingWindow.ts?raw"),
    },
    {
      fileName: "slidingwindow.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/sliding-window/slidingwindow.go?raw"),
    },
    {
      fileName: "sliding_window_log.lua",
      role: "Redis Lua script",
      language: "config",
      load: () => import("@/snippets/sliding-window/sliding_window_log.lua?raw"),
    },
  ],
};
