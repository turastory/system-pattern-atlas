import type { Pattern } from "@/entities/pattern/model/pattern";

export const hybridLogicalClockPattern: Pattern = {
  slug: "hybrid-logical-clock",
  name: "Hybrid Logical Clock",
  nameKo: "하이브리드 논리 시계",
  aliases: [
    "HLC",
    "hybrid time",
    "하이브리드 타임",
    "logical physical clock",
    "cluster_logical_timestamp",
    "max offset",
    "최대 시계 오차",
    "uncertainty interval",
    "불확실성 구간",
  ],
  kind: "concept",
  category: "time-order",
  summary:
    "물리 시각에 논리 카운터를 더해 시계 오차가 있어도 인과 순서를 지키는 타임스탬프를 만듭니다",
  description:
    "타임스탬프를 (l, c) 두 값으로 매기는 시계입니다. l은 노드가 읽거나 전해 들은 가장 큰 물리 시각이고, c는 같은 l 안에서 일어난 사건을 셉니다. 받는 쪽 시계가 뒤처져 있어도 받은 사건은 보낸 사건보다 큰 값을 받고, l은 시계 동기화 오차 안에서 물리 시각을 따라갑니다. 램포트 시계처럼 인과 순서를 지키면서 물리 시각으로 스냅숏을 읽을 수 있습니다. CockroachDB와 YugabyteDB가 트랜잭션 타임스탬프로 씁니다. CockroachDB는 다른 노드들과 시계가 최대 오차에 가깝게 어긋난 노드를 스스로 종료시킵니다.",
  tags: ["CockroachDB", "YugabyteDB", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/hybrid-logical-clock/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/hybrid-logical-clock/HybridLogicalClockStory").then(
      (m) => m.HybridLogicalClockStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/hybrid-logical-clock/HybridLogicalClockThumbnail").then(
      (m) => m.HybridLogicalClockThumbnail,
    ),
  sources: [
    {
      fileName: "hlc.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/hybrid-logical-clock/hlc.ts?raw"),
    },
    {
      fileName: "hlc.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/hybrid-logical-clock/hlc.go?raw"),
    },
    {
      fileName: "hlc_timestamps.sql",
      role: "CockroachDB SQL",
      language: "config",
      load: () => import("@/snippets/hybrid-logical-clock/hlc_timestamps.sql?raw"),
    },
  ],
};
