import type { Pattern } from "@/entities/pattern/model/pattern";

export const cqrsPattern: Pattern = {
  slug: "cqrs",
  name: "CQRS",
  nameKo: "CQRS",
  aliases: [
    "command query responsibility segregation",
    "read model",
    "write model",
    "projection",
    "materialized view",
    "command query separation",
    "CQS",
    "명령 질의 책임 분리",
    "읽기 모델",
    "프로젝션",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "쓰기 모델과 읽기 모델을 나눕니다",
  description:
    "명령은 업무 규칙에 맞춘 쓰기 모델을 고치고, 조회는 화면 모양에 맞춘 별도의 읽기 모델을 읽어 쓰기 스키마의 조인을 건너뜁니다. 읽기 모델은 명령 트랜잭션 안에서 고치거나, 프로젝터가 이벤트로 나중에 반영합니다. 나중에 반영하면 프로젝션이 따라잡거나 조회가 기다리기 전까지 쓴 사람도 자기 쓰기를 못 보는 구간이 생깁니다. 읽기 쪽은 흔히 이벤트 소싱이나 트랜잭셔널 아웃박스로 채웁니다. Fowler는 대부분의 시스템에서 CQRS가 위험한 복잡성을 더한다고 경고합니다. PostgreSQL 17.12로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["PostgreSQL", "Marten", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/cqrs/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/cqrs/CqrsStory").then((m) => m.CqrsStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cqrs/CqrsThumbnail").then((m) => m.CqrsThumbnail),
  sources: [
    {
      fileName: "cqrs.ts",
      role: "TypeScript (write model, projector with a checkpoint, read model, wait for a position)",
      language: "typescript",
      load: () => import("@/snippets/cqrs/cqrs.ts?raw"),
    },
    {
      fileName: "cqrs.go",
      role: "Go (polling projector and WaitFor on a sync.Cond)",
      language: "go",
      load: () => import("@/snippets/cqrs/cqrs.go?raw"),
    },
    {
      fileName: "read-model.sql",
      role: "PostgreSQL 17 order_events, read tables, checkpoint and project_orders",
      language: "config",
      load: () => import("@/snippets/cqrs/read-model.sql?raw"),
    },
  ],
};
