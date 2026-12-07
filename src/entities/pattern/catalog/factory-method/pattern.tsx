import type { Pattern } from "@/entities/pattern/model/pattern";

export const factoryMethodPattern: Pattern = {
  slug: "factory-method",
  name: "Factory Method",
  nameKo: "팩토리 메서드",
  aliases: [
    "Virtual Constructor",
    "factory",
    "factory function",
    "constructor function",
    "가상 생성자",
    "팩토리 함수",
  ],
  kind: "pattern",
  category: "gof-creational",
  summary: "어떤 객체를 만들지를 하위 클래스나 함수에 맡깁니다",
  description:
    "GoF 생성 패턴입니다. 크리에이터는 제품을 직접 만들지 않고 팩토리 메서드를 부르고, 어떤 구체 제품을 돌려줄지는 하위 클래스가 정합니다. Go에서는 같은 구조를 인터페이스를 돌려주는 함수로 쓰고, 제품이 필요한 코드가 부를 수 있는 자리에 둡니다. 필수 필드나 새 제품 종류가 생겨도 호출하는 곳마다 고치지 않고 팩토리만 고치며, 테스트는 가짜를 넣을 수 있습니다. 작은 Go lab에서 두 가지 변경이 건드린 파일을 팩토리 메서드 없이, 그리고 팩토리 메서드를 두고 세고, 컴파일되는 빠뜨린 호출 지점을 재현하고, 팩토리 호출 비용을 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/factory-method/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/factory-method/FactoryMethodStory").then(
      (m) => m.FactoryMethodStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/factory-method/FactoryMethodThumbnail").then(
      (m) => m.FactoryMethodThumbnail,
    ),
  sources: [
    {
      fileName: "mailer.ts",
      role: "TypeScript (the Notifier creator with createMailer as the factory method, and the createMailer function form)",
      language: "typescript",
      load: () => import("@/snippets/factory-method/mailer.ts?raw"),
    },
    {
      fileName: "mailer.go",
      role: "Go (New returns the Mailer interface; Notifier holds the factory method in a field)",
      language: "go",
      load: () => import("@/snippets/factory-method/mailer.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config: depguard keeps concrete mailers inside the mail package, exhaustruct_v5 checks every product field; verified by golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/factory-method/golangci.yml?raw"),
    },
  ],
};
