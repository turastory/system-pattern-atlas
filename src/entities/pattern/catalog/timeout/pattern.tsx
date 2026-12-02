import type { Pattern } from "@/entities/pattern/model/pattern";

export const timeoutPattern: Pattern = {
  slug: "timeout",
  name: "Timeout",
  nameKo: "타임아웃",
  aliases: [
    "연결 타임아웃",
    "요청 타임아웃",
    "connect timeout",
    "read timeout",
    "request timeout",
    "per_try_timeout",
    "504 Gateway Timeout",
    "context.WithTimeout",
    "AbortSignal.timeout",
  ],
  kind: "pattern",
  category: "timeout",
  summary: "응답을 기다리는 시간에 상한을 둬 자원이 묶이지 않게 합니다",
  description:
    "원격 호출이 응답을 기다리는 시간에 상한을 둡니다. 연결을 맺는 시간과 응답을 기다리는 시간을 따로 제한하고, 재시도까지 합친 전체 시간에도 상한을 둡니다. 상한이 지나면 기다림을 멈추고 실패로 처리하므로, 호출하는 쪽의 스레드와 연결이 풀려납니다.",
  tags: ["Envoy", "TypeScript", "Go", "net/http"],
  loadGuide: () => import("@/entities/pattern/catalog/timeout/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/timeout/TimeoutDemo").then((m) => m.TimeoutDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/timeout/TimeoutStory").then((m) => m.TimeoutStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/timeout/TimeoutThumbnail").then((m) => m.TimeoutThumbnail),
  sources: [
    {
      fileName: "timeouts.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/timeout/timeouts.ts?raw"),
    },
    {
      fileName: "timeout.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/timeout/timeout.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy",
      language: "config",
      load: () => import("@/snippets/timeout/envoy.yaml?raw"),
    },
  ],
};
