import type { Pattern } from "@/entities/pattern/model/pattern";

export const decoratorPattern: Pattern = {
  slug: "decorator",
  name: "Decorator",
  nameKo: "데코레이터",
  aliases: ["Wrapper", "middleware", "래퍼", "미들웨어"],
  kind: "pattern",
  category: "gof-structural",
  summary: "같은 인터페이스로 감싸 기능을 덧붙입니다",
  description:
    "GoF 구조 패턴입니다. 데코레이터는 감싸는 컴포넌트의 인터페이스를 그대로 따르고, 요청을 컴포넌트에 넘기며 넘기기 전이나 후에 자기 일을 합니다. 기능 조합마다 하위 클래스를 만드는 대신 기능 하나를 객체 하나로 만들어 필요한 순서와 개수로 쌓습니다. Go에서는 http.RoundTripper나 io.Reader가 흔한 컴포넌트입니다. 작은 Go lab에서 데코레이터가 있을 때와 없을 때 필요한 타입 수, 층의 순서가 바꾸는 결과, 층마다 드는 비용을 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/decorator/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/decorator/DecoratorStory").then((m) => m.DecoratorStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/decorator/DecoratorThumbnail").then(
      (m) => m.DecoratorThumbnail,
    ),
  sources: [
    {
      fileName: "httpClient.ts",
      role: "TypeScript (logging, auth, retry, timeout and metrics decorators around one Send function, composed with chain)",
      language: "typescript",
      load: () => import("@/snippets/decorator/httpClient.ts?raw"),
    },
    {
      fileName: "decorator.go",
      role: "Go (decorators over http.RoundTripper and Chain; the test checks the order effects and has the benchmark)",
      language: "go",
      load: () => import("@/snippets/decorator/decorator.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config with a forbidigo rule against http.Get and http.DefaultClient, which skip the decorated client; verified by golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/decorator/golangci.yml?raw"),
    },
  ],
};
