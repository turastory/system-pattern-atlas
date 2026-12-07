import type { Pattern } from "@/entities/pattern/model/pattern";

export const eventSourcingPattern: Pattern = {
  slug: "event-sourcing",
  name: "Event Sourcing",
  nameKo: "이벤트 소싱",
  aliases: [
    "event store",
    "event stream",
    "append-only log",
    "snapshot",
    "upcasting",
    "expected version",
    "temporal query",
    "rehydration",
    "이벤트 저장소",
    "이벤트 스트림",
    "스냅숏",
    "업캐스팅",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "현재 상태 대신 변경 이벤트를 쌓고 상태는 재생해 만듭니다",
  description:
    "현재 상태를 덮어쓰지 않고 엔티티의 모든 변경을 이벤트 스트림에 추가하고, 상태는 스트림을 재생해 만듭니다. 이력, 과거 시점 조회, 새 읽기 모델이 같은 이벤트에서 나옵니다. 대신 스트림이 길수록 재생이 느려져 스냅숏을 두고, 동시 쓰기는 예상 버전으로 막고, 옛 형식의 이벤트는 읽을 때마다 업캐스팅하고, 이벤트로 만든 뷰는 최종 일관성만 보장합니다. PostgreSQL 17.12로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["PostgreSQL", "KurrentDB", "Marten", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/event-sourcing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/event-sourcing/EventSourcingStory").then(
      (m) => m.EventSourcingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/event-sourcing/EventSourcingThumbnail").then(
      (m) => m.EventSourcingThumbnail,
    ),
  sources: [
    {
      fileName: "eventStore.ts",
      role: "TypeScript (event store with expected versions, snapshots, upcasting, state as of a time)",
      language: "typescript",
      load: () => import("@/snippets/event-sourcing/eventStore.ts?raw"),
    },
    {
      fileName: "eventstore.go",
      role: "Go (concurrent-safe event store and a withdraw command that retries on conflict)",
      language: "go",
      load: () => import("@/snippets/event-sourcing/eventstore.go?raw"),
    },
    {
      fileName: "event-store.sql",
      role: "PostgreSQL 17 events table, append-only trigger, append_events with expected version, snapshots",
      language: "config",
      load: () => import("@/snippets/event-sourcing/event-store.sql?raw"),
    },
  ],
};
