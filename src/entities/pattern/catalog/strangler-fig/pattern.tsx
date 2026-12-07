import type { Pattern } from "@/entities/pattern/model/pattern";

export const stranglerFigPattern: Pattern = {
  slug: "strangler-fig",
  name: "Strangler Fig",
  nameKo: "스트랭글러 피그",
  aliases: [
    "strangler pattern",
    "strangler application",
    "strangler facade",
    "incremental migration",
    "legacy modernization",
    "shadow comparison",
    "transitional architecture",
    "스트랭글러 패턴",
    "스트랭글러 퍼사드",
    "점진적 이전",
    "레거시 현대화",
    "섀도 비교",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "옛 시스템 앞에 새 시스템을 두고 기능을 하나씩 옮깁니다",
  description:
    "옛 시스템 앞의 퍼사드가 모든 요청을 가로채, 엔드포인트마다 옛 시스템이나 새 시스템으로 보냅니다. 퍼사드의 라우팅을 바꿔 엔드포인트를 하나씩 옮기고, 옮기기 전에 옛 답과 비교하고, 문제가 생기면 라우팅 한 줄로 되돌립니다. 이전하는 동안 클라이언트는 바뀌지 않지만 두 시스템이 오래 함께 돌고, 공유 데이터베이스에 쓴 데이터는 라우트와 함께 되돌아가지 않습니다. nginx 1.30.8 퍼사드, Go 시스템 둘, PostgreSQL 17로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["nginx", "PostgreSQL", "migration", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/strangler-fig/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/strangler-fig/StranglerFigStory").then(
      (m) => m.StranglerFigStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/strangler-fig/StranglerFigThumbnail").then(
      (m) => m.StranglerFigThumbnail,
    ),
  sources: [
    {
      fileName: "strangler.ts",
      role: "TypeScript (the facade's routing table per step, and a shadow comparison for reads)",
      language: "typescript",
      load: () => import("@/snippets/strangler-fig/strangler.ts?raw"),
    },
    {
      fileName: "strangler.go",
      role: "Go (a facade that moves and rolls back routes without dropping requests)",
      language: "go",
      load: () => import("@/snippets/strangler-fig/strangler.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx facade: a map from method and path to the legacy or new system",
      language: "config",
      load: () => import("@/snippets/strangler-fig/nginx.conf?raw"),
    },
  ],
};
