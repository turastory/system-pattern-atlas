import type { Pattern } from "@/entities/pattern/model/pattern";

export const fallaciesDistributedPattern: Pattern = {
  slug: "fallacies-distributed",
  name: "Fallacies of Distributed Computing",
  nameKo: "분산 컴퓨팅의 오류",
  aliases: [
    "8 fallacies",
    "fallacies of distributed systems",
    "Deutsch's fallacies",
    "network is reliable",
    "분산 컴퓨팅의 여덟 가지 오류",
    "분산 시스템의 오류",
    "네트워크는 믿을 만하다",
  ],
  kind: "concept",
  category: "distributed-theorems",
  summary:
    "분산 시스템을 만들 때 흔히 하는 '네트워크는 믿을 만하다', '지연은 0이다' 같은 여덟 가지 잘못된 가정",
  description:
    "Arnon Rotem-Gal-Oz의 해설에 따르면 1994년 Sun의 Peter Deutsch가 일곱 가지를 적고 1997년 James Gosling이 하나를 더한, 결국 틀리는 네트워크에 대한 가정 여덟 가지입니다. 이 가정대로 짠 클라이언트는 테스트 네트워크에서는 돌다가 운영 환경에서 깨집니다. 잃어버린 메시지는 끝나지 않는 호출이 되고, 재시도는 두 번 결제하고, 잘게 나눈 호출은 호출마다 왕복 시간을 냅니다. go test 안에서 시드를 고정한 시뮬레이션으로, 메시지 2%를 잃는 가짜 네트워크에 결제 호출 1,000번을 보내 타임아웃 없는 클라이언트, 타임아웃과 재시도를 둔 클라이언트, 멱등 키까지 붙인 클라이언트를 비교합니다.",
  tags: ["Go", "TypeScript", "gRPC", "Network"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/fallacies-distributed/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/fallacies-distributed/FallaciesDistributedStory").then(
      (m) => m.FallaciesDistributedStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/fallacies-distributed/FallaciesDistributedThumbnail").then(
      (m) => m.FallaciesDistributedThumbnail,
    ),
  sources: [
    {
      fileName: "fallacies.ts",
      role: "TypeScript (the fake network, the payment server and the client with timeout, retries and an idempotency key; the story replays the recorded runs with it)",
      language: "typescript",
      load: () => import("@/snippets/fallacies-distributed/fallacies.ts?raw"),
    },
    {
      fileName: "client.go",
      role: "Go (the same model; the recorded runs used it inside go test)",
      language: "go",
      load: () => import("@/snippets/fallacies-distributed/client.go?raw"),
    },
    {
      fileName: "service-config.json",
      role: "gRPC service config with a deadline and a retry policy; parsed by grpc-go v1.85.0 in the recorded run",
      language: "config",
      load: () => import("@/snippets/fallacies-distributed/service-config.json?raw"),
    },
  ],
};
