import type { Pattern } from "@/entities/pattern/model/pattern";

export const cellBasedArchitecturePattern: Pattern = {
  slug: "cell-based-architecture",
  name: "Cell-Based Architecture",
  nameKo: "셀 기반 아키텍처",
  aliases: [
    "cells",
    "cellular architecture",
    "blast radius",
    "cell router",
    "partition key",
    "deployment stamps",
    "scale unit",
    "셀",
    "셀룰러 아키텍처",
    "장애 영향 범위",
    "셀 라우터",
  ],
  kind: "pattern",
  category: "redundancy",
  summary: "독립된 작은 복제본(셀)으로 나눠 장애 영향 범위를 셀 하나로 줄입니다",
  description:
    "워크로드를 상태를 나누지 않는 독립된 복제본 여러 개로 나누고, 얇은 셀 라우터가 파티션 키로 요청을 각 셀에 보냅니다. 독 요청이나 잘못된 배포 같은 장애가 셀 하나에 갇히고, 변경도 셀 하나씩 배포해 영향받는 고객을 줄입니다. 대신 인프라 사본과 배포 자동화가 늘고, 라우터와 매핑은 모든 셀이 함께 쓰며, 같은 셀의 고객은 운명을 함께합니다. 장면은 Envoy 1.36.4를 셀 라우터로 두고 한 컨테이너 안의 프로세스 묶음을 셀로 둔 로컬 실행 기록입니다.",
  tags: ["AWS", "Azure", "Slack", "Envoy", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/cell-based-architecture/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/cell-based-architecture/CellBasedArchitectureStory").then(
      (m) => m.CellBasedArchitectureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cell-based-architecture/CellBasedArchitectureThumbnail").then(
      (m) => m.CellBasedArchitectureThumbnail,
    ),
  sources: [
    {
      fileName: "cellRouter.ts",
      role: "TypeScript (modulo mapping and a full mapping table for the cell router)",
      language: "typescript",
      load: () => import("@/snippets/cell-based-architecture/cellRouter.ts?raw"),
    },
    {
      fileName: "rollout.go",
      role: "Go (deploy cell by cell with a bake time and roll back on errors)",
      language: "go",
      load: () => import("@/snippets/cell-based-architecture/rollout.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy as the cell router",
      language: "config",
      load: () => import("@/snippets/cell-based-architecture/envoy.yaml?raw"),
    },
  ],
};
