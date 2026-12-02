import type { Pattern } from "@/entities/pattern/model/pattern";

export const dualWritePattern: Pattern = {
  slug: "dual-write",
  name: "Dual Write",
  nameKo: "이중 쓰기",
  aliases: [
    "dual write problem",
    "dual writes",
    "이중 쓰기 문제",
    "듀얼 라이트",
    "stale set",
    "version_type=external",
  ],
  kind: "antipattern",
  category: "messaging",
  summary:
    "DB와 브로커, 캐시, 검색 인덱스에 트랜잭션 없이 따로 써서 한쪽만 반영되거나 순서가 뒤바뀝니다",
  description:
    "요청 처리 코드가 DB에 커밋하고 같은 변경을 브로커, 캐시, 검색 인덱스에 따로 씁니다. 둘 사이에 프로세스가 죽으면 한쪽만 반영되고, 같은 행을 동시에 고치는 요청은 두 저장소에 다른 순서로 도착할 수 있습니다. 어느 쪽이든 다시 맞출 기록이 없어 어긋난 채로 남습니다.",
  tags: ["Elasticsearch", "Kafka Connect", "Debezium", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/dual-write/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/dual-write/DualWriteDemo").then((m) => m.DualWriteDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/dual-write/DualWriteStory").then((m) => m.DualWriteStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dual-write/DualWriteThumbnail").then(
      (m) => m.DualWriteThumbnail,
    ),
  sources: [
    {
      fileName: "dualWrite.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/dual-write/dualWrite.ts?raw"),
    },
    {
      fileName: "dualwrite.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/dual-write/dualwrite.go?raw"),
    },
    {
      fileName: "elasticsearch-sink.json",
      role: "Elasticsearch sink connector (Kafka Connect)",
      language: "config",
      load: () => import("@/snippets/dual-write/elasticsearch-sink.json?raw"),
    },
  ],
};
