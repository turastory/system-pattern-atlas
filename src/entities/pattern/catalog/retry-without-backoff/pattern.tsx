import type { Pattern } from "@/entities/pattern/model/pattern";

export const retryWithoutBackoffPattern: Pattern = {
  slug: "retry-without-backoff",
  name: "Retry Without Backoff",
  nameKo: "백오프 없는 재시도",
  aliases: [
    "tight retry loop",
    "immediate retry",
    "retry without delay",
    "retry loop",
    "즉시 재시도",
    "고정 간격 재시도",
    "재시도 루프",
  ],
  kind: "antipattern",
  category: "ops-anti",
  summary: "실패 즉시 같은 간격으로 재시도해 장애 난 쪽을 더 누릅니다",
  description:
    "실패한 요청을 장애가 얼마나 이어지든 곧바로, 또는 늘 같은 짧은 간격으로 다시 보내는 안티패턴입니다. 장애 동안 실패한 요청이 몇 배로 되돌아오고, 서버가 돌아온 뒤에도 클라이언트가 이미 포기한 시도로 큐가 가득 차 회복하지 못할 수 있습니다. 지터를 섞은 지수 백오프로 재시도를 흩고, 장애가 길면 재시도 할당량이나 예산으로 총량에 상한을 둡니다. go test 안에서 시드를 고정한 시뮬레이션으로, 초당 1,000개를 처리하는 서버에 초당 300개 요청을 보내며 1초와 3초 장애를 주고 즉시 재시도, 100ms 고정 간격, 백오프와 지터, AWS SDK 표준 모드의 재시도 할당량을 비교합니다.",
  tags: ["Go", "TypeScript", "AWS SDK", "Retry"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/retry-without-backoff/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/retry-without-backoff/RetryWithoutBackoffStory").then(
      (m) => m.RetryWithoutBackoffStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/retry-without-backoff/RetryWithoutBackoffThumbnail").then(
      (m) => m.RetryWithoutBackoffThumbnail,
    ),
  sources: [
    {
      fileName: "retry.ts",
      role: "TypeScript (the server, the clients and the retry policies; the story replays the recorded runs with it)",
      language: "typescript",
      load: () => import("@/snippets/retry-without-backoff/retry.ts?raw"),
    },
    {
      fileName: "retry.go",
      role: "Go (the same model; the recorded runs used it inside go test)",
      language: "go",
      load: () => import("@/snippets/retry-without-backoff/retry.go?raw"),
    },
    {
      fileName: "aws-config.ini",
      role: "Shared AWS config file with standard retries and three attempts; loaded by aws-sdk-go-v2 in the recorded run",
      language: "config",
      load: () => import("@/snippets/retry-without-backoff/aws-config.ini?raw"),
    },
  ],
};
