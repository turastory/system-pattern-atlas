import type { Pattern } from "@/entities/pattern/model/pattern";

export const changeDataCapturePattern: Pattern = {
  slug: "change-data-capture",
  name: "Change Data Capture",
  nameKo: "변경 데이터 캡처",
  aliases: [
    "CDC",
    "transaction log tailing",
    "log-based CDC",
    "binlog",
    "logical decoding",
    "Debezium",
    "변경 로그 캡처",
  ],
  kind: "pattern",
  category: "messaging",
  summary: "DB 커밋 로그를 읽어 행 변경을 이벤트로 내보냅니다",
  description:
    "커넥터가 MySQL binlog나 PostgreSQL WAL 같은 DB의 커밋 로그를 읽어, 커밋된 행 변경을 삽입, 수정, 삭제 이벤트로 Kafka 같은 로그에 내보냅니다. 처음에는 기존 행을 스냅샷으로 읽고 그 위치부터 로그를 따라갑니다. 커넥터가 재시작하면 마지막으로 기록한 위치부터 다시 읽으므로 전달은 최소 한 번이고, 순서는 행 단위로 지켜집니다.",
  tags: ["Debezium", "MySQL", "PostgreSQL", "Kafka Connect", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/change-data-capture/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/change-data-capture/ChangeDataCaptureDemo").then(
      (m) => m.ChangeDataCaptureDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/change-data-capture/ChangeDataCaptureStory").then(
      (m) => m.ChangeDataCaptureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/change-data-capture/ChangeDataCaptureThumbnail").then(
      (m) => m.ChangeDataCaptureThumbnail,
    ),
  sources: [
    {
      fileName: "cdc.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/change-data-capture/cdc.ts?raw"),
    },
    {
      fileName: "cdc.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/change-data-capture/cdc.go?raw"),
    },
    {
      fileName: "debezium-mysql-connector.json",
      role: "Debezium MySQL connector (Kafka Connect)",
      language: "config",
      load: () => import("@/snippets/change-data-capture/debezium-mysql-connector.json?raw"),
    },
  ],
};
