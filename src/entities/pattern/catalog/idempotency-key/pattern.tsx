import type { Pattern } from "@/entities/pattern/model/pattern";

export const idempotencyKeyPattern: Pattern = {
  slug: "idempotency-key",
  name: "Idempotency Key",
  nameKo: "멱등 키",
  aliases: [
    "멱등성 키",
    "Idempotency-Key header",
    "Idempotency-Key",
    "idempotent request",
    "ClientToken",
    "client request token",
    "Idempotent-Replayed",
    "중복 결제 방지",
  ],
  kind: "pattern",
  category: "idempotency",
  summary: "요청마다 고유 키를 붙여 같은 키의 재요청에는 저장한 첫 결과를 돌려줍니다",
  description:
    "클라이언트가 작업마다 고유한 키를 만들어 요청과 모든 재시도에 붙입니다. 서버는 처음 본 키의 요청만 실행해 응답을 키와 함께 저장하고, 같은 키의 재요청에는 저장한 응답을 돌려줍니다. 실행 중인 키에 온 요청과 같은 키로 내용이 다른 요청은 거절하고, 키는 정한 보관 기간이 지나면 지웁니다.",
  tags: ["Stripe", "PostgreSQL", "IETF draft", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/idempotency-key/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/idempotency-key/IdempotencyKeyDemo").then(
      (m) => m.IdempotencyKeyDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/idempotency-key/IdempotencyKeyStory").then(
      (m) => m.IdempotencyKeyStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/idempotency-key/IdempotencyKeyThumbnail").then(
      (m) => m.IdempotencyKeyThumbnail,
    ),
  sources: [
    {
      fileName: "idempotencyKey.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/idempotency-key/idempotencyKey.ts?raw"),
    },
    {
      fileName: "idempotency.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/idempotency-key/idempotency.go?raw"),
    },
    {
      fileName: "idempotency_keys.sql",
      role: "PostgreSQL",
      language: "config",
      load: () => import("@/snippets/idempotency-key/idempotency_keys.sql?raw"),
    },
  ],
};
