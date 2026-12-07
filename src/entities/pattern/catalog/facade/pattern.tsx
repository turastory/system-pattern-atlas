import type { Pattern } from "@/entities/pattern/model/pattern";

export const facadePattern: Pattern = {
  slug: "facade",
  name: "Facade",
  nameKo: "퍼사드",
  aliases: [
    "Facade pattern",
    "Façade",
    "unified interface",
    "subsystem facade",
    "파사드",
    "퍼사드 패턴",
    "단일 진입점",
  ],
  kind: "pattern",
  category: "gof-structural",
  summary: "복잡한 하위 시스템 앞에 단순한 입구 하나를 둡니다",
  description:
    "GoF 구조 패턴입니다. 클라이언트는 더 높은 수준의 인터페이스 하나를 부르고, 퍼사드가 하위 시스템의 클래스들을 맞는 순서로 부릅니다. 호출 순서와 되돌리기가 한곳에 모여, 하위 시스템 안의 변경이 모든 클라이언트 대신 퍼사드에서 멈춥니다. 퍼사드가 주지 않는 기능이 필요한 클라이언트는 하위 시스템을 직접 쓸 수 있고, 모든 요청을 받는 퍼사드는 모든 것에 결합됩니다. 작은 Go lab에서 배송 API 변경으로 바뀐 클라이언트 파일을 퍼사드 없이, 그리고 퍼사드를 두고 세고, 퍼사드가 커질 때 메서드 수와 클라이언트의 의존이 어떻게 변했는지 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/facade/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/facade/FacadeStory").then((m) => m.FacadeStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/facade/FacadeThumbnail").then((m) => m.FacadeThumbnail),
  sources: [
    {
      fileName: "orderFacade.ts",
      role: "TypeScript (an OrderFacade with one placeOrder method over four subsystems, undoing earlier steps on failure)",
      language: "typescript",
      load: () => import("@/snippets/facade/orderFacade.ts?raw"),
    },
    {
      fileName: "facade.go",
      role: "Go (the subsystem interfaces and OrderFacade.PlaceOrder; the test checks the call order and the undo steps)",
      language: "go",
      load: () => import("@/snippets/facade/facade.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config with a depguard rule that keeps client code off three subsystems; verified by golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/facade/golangci.yml?raw"),
    },
  ],
};
