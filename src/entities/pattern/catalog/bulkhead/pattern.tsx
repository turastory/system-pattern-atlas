import type { Pattern } from "@/entities/pattern/model/pattern";

export const bulkheadPattern: Pattern = {
  slug: "bulkhead",
  name: "Bulkhead",
  nameKo: "벌크헤드",
  aliases: [
    "격벽",
    "thread pool isolation",
    "resource isolation",
    "자원 격리",
    "maxConcurrentCalls",
    "BulkheadFullException",
    "ThreadPoolBulkhead",
    "max_pending_requests",
    "connectionPool",
  ],
  kind: "pattern",
  category: "isolation",
  summary: "자원을 칸막이로 나눠 한 의존성이 모든 자원을 쓰지 못하게 합니다",
  description:
    "스레드, 커넥션, 동시 호출 수 같은 자원을 의존성이나 소비자마다 따로 나눠 줍니다. 한 의존성이 느려지면 자기 몫의 자원만 다 쓰고, 넘치는 호출은 잠시 기다리거나 바로 실패합니다. 다른 의존성을 부르는 호출은 자기 몫으로 계속 돌아갑니다.",
  tags: ["Resilience4j", "Spring Boot", "Envoy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/bulkhead/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/bulkhead/BulkheadDemo").then((m) => m.BulkheadDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/bulkhead/BulkheadStory").then((m) => m.BulkheadStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/bulkhead/BulkheadThumbnail").then(
      (m) => m.BulkheadThumbnail,
    ),
  sources: [
    {
      fileName: "bulkhead.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/bulkhead/bulkhead.ts?raw"),
    },
    {
      fileName: "bulkhead.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/bulkhead/bulkhead.go?raw"),
    },
    {
      fileName: "application.yml",
      role: "Resilience4j (Spring Boot)",
      language: "config",
      load: () => import("@/snippets/bulkhead/application.yml?raw"),
    },
  ],
};
