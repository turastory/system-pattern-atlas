import type { Pattern } from "@/entities/pattern/model/pattern";

export const lbAlgorithmsPattern: Pattern = {
  slug: "lb-algorithms",
  name: "Load Balancing Algorithms",
  nameKo: "부하 분산 알고리즘",
  aliases: [
    "round robin",
    "least request",
    "least connections",
    "least_conn",
    "power of two choices",
    "P2C",
    "random two least_conn",
    "LEAST_REQUEST",
    "RING_HASH",
    "MAGLEV",
    "라운드 로빈",
    "최소 연결",
    "두 개 중 고르기",
  ],
  kind: "concept",
  category: "load-balancing",
  summary: "라운드 로빈, 최소 요청, 두 개 중 고르기 같은 규칙으로 요청을 받을 서버를 정합니다",
  description:
    "라운드 로빈은 서버를 차례로 고르고, 느린 서버에도 같은 몫을 보내 그 서버의 대기열을 키웁니다. 최소 요청은 진행 중인 요청이 가장 적은 서버를 골라 느린 서버를 피하지만, 숫자가 늦거나 로드 밸런서가 여럿이면 모두 같은 서버로 몰릴 수 있습니다. 두 개 중 고르기(P2C)는 무작위 두 서버 중 덜 바쁜 쪽을 골라 전체를 훑지 않고도 비슷한 결과를 냅니다. 같은 키를 같은 서버로 보내야 하면 해시를 쓰고, 일관 해싱은 서버가 늘 때 옮겨 가는 키를 줄입니다. nginx 1.30.8과 Envoy 1.36.4로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["nginx", "Envoy", "HAProxy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/lb-algorithms/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/lb-algorithms/LbAlgorithmsStory").then(
      (m) => m.LbAlgorithmsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/lb-algorithms/LbAlgorithmsThumbnail").then(
      (m) => m.LbAlgorithmsThumbnail,
    ),
  sources: [
    {
      fileName: "pickers.ts",
      role: "TypeScript (round robin, least request, two choices, hash ring)",
      language: "typescript",
      load: () => import("@/snippets/lb-algorithms/pickers.ts?raw"),
    },
    {
      fileName: "p2c.go",
      role: "Go (round robin and two random choices over requests in flight)",
      language: "go",
      load: () => import("@/snippets/lb-algorithms/p2c.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx upstream methods",
      language: "config",
      load: () => import("@/snippets/lb-algorithms/nginx.conf?raw"),
    },
  ],
};
