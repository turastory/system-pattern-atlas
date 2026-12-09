import type { Pattern } from "@/entities/pattern/model/pattern";

export const snowflakeServerPattern: Pattern = {
  slug: "snowflake-server",
  name: "Snowflake Server",
  nameKo: "스노우플레이크 서버",
  aliases: [
    "configuration drift",
    "hand-configured server",
    "pet server",
    "snowflake",
    "구성 드리프트",
    "설정 드리프트",
    "손으로 설정한 서버",
  ],
  kind: "antipattern",
  category: "ops-anti",
  summary: "손으로 쌓은 설정 때문에 다시 만들거나 똑같이 복제할 수 없는 서버가 됩니다",
  description:
    "운영 서버에 패치, 업그레이드, 설정 변경을 손으로 쌓아 서버마다 하나뿐인 구성이 되는 안티패턴입니다. 손으로 적용한 변경은 일부 서버를 빠뜨리고 핫픽스는 기록되지 않아, 서버끼리도 기록과도 구성이 벌어지고 죽은 서버를 원래대로 다시 만들 수 없습니다. 구성 전체를 버전 관리에 선언하고 서버를 그 정의로 만드는 것이 해법이고, 구성 동기화로 다시 적용하거나, 피닉스 서버처럼 주기적으로 다시 만들거나, 불변 서버처럼 실행 중인 서버는 고치지 않고 정의에서 교체합니다. go test 안에서 시드를 고정한 시뮬레이션으로 만든 예시 서버 8대에 같은 변경 48번을 손으로, 동기화로, 피닉스 서버로, 불변 서버로 적용해 비교하고, kubeconform으로 손으로 고친 Deployment도 스키마 검증은 통과하며 드리프트 검사만 잡는 것을 보입니다.",
  tags: ["Go", "TypeScript", "Kubernetes", "Configuration"],
  loadGuide: () => import("@/entities/pattern/catalog/snowflake-server/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/snowflake-server/SnowflakeServerStory").then(
      (m) => m.SnowflakeServerStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/snowflake-server/SnowflakeServerThumbnail").then(
      (m) => m.SnowflakeServerThumbnail,
    ),
  sources: [
    {
      fileName: "fleet.ts",
      role: "TypeScript (the fleet model under four strategies and a drift check; the story replays the recorded runs with it)",
      language: "typescript",
      load: () => import("@/snippets/snowflake-server/fleet.ts?raw"),
    },
    {
      fileName: "fleet.go",
      role: "Go (the same model; the recorded runs used it inside go test)",
      language: "go",
      load: () => import("@/snippets/snowflake-server/fleet.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "The declared definition as a Kubernetes Deployment; kubeconform accepted it and a hand-edited copy, and the drift check finds the edits",
      language: "config",
      load: () => import("@/snippets/snowflake-server/deployment.yaml?raw"),
    },
  ],
};
