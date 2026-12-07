import type { Pattern } from "@/entities/pattern/model/pattern";

export const solidPattern: Pattern = {
  slug: "solid",
  name: "SOLID",
  nameKo: "SOLID 원칙",
  aliases: [
    "SRP",
    "OCP",
    "LSP",
    "ISP",
    "DIP",
    "single responsibility principle",
    "open-closed principle",
    "Liskov substitution principle",
    "interface segregation principle",
    "dependency inversion principle",
    "단일 책임 원칙",
    "개방 폐쇄 원칙",
    "리스코프 치환 원칙",
    "인터페이스 분리 원칙",
    "의존성 역전 원칙",
  ],
  kind: "concept",
  category: "principles",
  summary: "객체 지향 설계의 다섯 원칙",
  description:
    "Robert C. Martin이 정리한 다섯 설계 원칙입니다. 단일 책임, 개방 폐쇄, 리스코프 치환, 인터페이스 분리, 의존성 역전은 한 종류의 변경이 건드리는 코드를 줄이도록 코드를 놓는 방법을 말합니다. 같은 이유로 바뀌는 것을 모으고, 동작하던 코드를 고치지 않고 변형을 더하고, 하위 타입이 호출자의 기대를 지키게 하고, 클라이언트에게 작은 인터페이스를 주고, 정책이 세부가 구현할 추상을 소유하게 합니다. 대비한 변경이 실제로 올 때 값을 하는 설계 휴리스틱입니다. 변경 뒤 다시 돈 테스트, 형식 추가로 고친 파일, 컴파일러가 통과시킨 저장소를 잡은 계약 테스트, 테스트 가짜의 빈 메서드, 정책이 끌어오는 패키지 수를 원칙마다 하나씩 Go로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "golangci-lint", "Java", ".NET"],
  loadGuide: () => import("@/entities/pattern/catalog/solid/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/solid/SolidStory").then((m) => m.SolidStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/solid/SolidThumbnail").then((m) => m.SolidThumbnail),
  sources: [
    {
      fileName: "solid.ts",
      role: "TypeScript (one small shape per principle: split modules, an exporter registry, a store contract, two-method interfaces, a policy-owned Notifier)",
      language: "typescript",
      load: () => import("@/snippets/solid/solid.ts?raw"),
    },
    {
      fileName: "solid.go",
      role: "Go (a Store contract every implementation runs, small interfaces grouped like io.ReadWriter, and a billing policy that declares Notifier)",
      language: "go",
      load: () => import("@/snippets/solid/solid.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint interfacebloat (max 4 methods) and depguard (billing must not import mail details)",
      language: "config",
      load: () => import("@/snippets/solid/golangci.yml?raw"),
    },
  ],
};
