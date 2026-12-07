import type { Pattern } from "@/entities/pattern/model/pattern";

export const adapterPattern: Pattern = {
  slug: "adapter",
  name: "Adapter",
  nameKo: "어댑터",
  aliases: ["Wrapper", "object adapter", "class adapter", "translator", "래퍼", "객체 어댑터"],
  kind: "pattern",
  category: "gof-structural",
  summary: "맞지 않는 인터페이스를 원하는 모양으로 바꿔 줍니다",
  description:
    "GoF 구조 패턴입니다. 클라이언트는 타깃 인터페이스에 맞춰 쓰고, 어댑터가 기존 클래스(어댑티)를 감싸 어댑티의 연산을 불러 타깃을 구현합니다. Go에서 객체 어댑터는 라이브러리 클라이언트를 필드로 품고 클라이언트의 인터페이스를 만족하는 구조체입니다. 라이브러리를 바꿀 때 호출하는 곳을 모두 고치는 대신 어댑터를 하나 새로 쓰고, 층 하나와 인터페이스를 거치는 호출 한 번을 비용으로 냅니다. 작은 Go lab에서 결제 SDK 교체로 바뀐 파일을 어댑터 없이, 그리고 어댑터를 두고 세고 호출 비용을 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/adapter/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/adapter/AdapterStory").then((m) => m.AdapterStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/adapter/AdapterThumbnail").then((m) => m.AdapterThumbnail),
  sources: [
    {
      fileName: "paymentGateway.ts",
      role: "TypeScript (the PaymentGateway target and object adapters for two payment SDK shapes)",
      language: "typescript",
      load: () => import("@/snippets/adapter/paymentGateway.ts?raw"),
    },
    {
      fileName: "adapter.go",
      role: "Go (the Gateway interface, Acme and Zeta adapters, compile-time checks; the test has the benchmark)",
      language: "go",
      load: () => import("@/snippets/adapter/adapter.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config with a depguard rule that lets only the payments package import the SDK; verified by golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/adapter/golangci.yml?raw"),
    },
  ],
};
