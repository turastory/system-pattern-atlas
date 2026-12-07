import type { Pattern } from "@/entities/pattern/model/pattern";

export const abstractFactoryPattern: Pattern = {
  slug: "abstract-factory",
  name: "Abstract Factory",
  nameKo: "추상 팩토리",
  aliases: ["Kit", "product family", "킷", "제품군"],
  kind: "pattern",
  category: "gof-creational",
  summary: "서로 어울리는 객체 묶음을 구체 클래스를 몰라도 한 번에 만들게 합니다",
  description:
    "GoF 생성 패턴입니다. 추상 팩토리는 제품 종류마다 만드는 연산을 하나씩 선언하고, 제품군마다 구체 팩토리가 그 제품군의 제품을 만듭니다. 팩토리 하나로 만든 클라이언트는 다른 제품군의 제품을 섞을 수 없고, 제품군을 바꿀 때는 팩토리 하나만 바꿉니다. 대신 제품 종류를 더하면 팩토리 인터페이스와 모든 구체 팩토리가 바뀝니다. 작은 Go lab에서 섞인 블롭 저장소와 큐가 작업을 잃는 모습, 새 제품군과 새 제품 종류가 바꾼 파일 수, 제품군 하나만 허용하는 설정 스키마 검사를 로컬 실행 기록으로 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "JSON Schema"],
  loadGuide: () => import("@/entities/pattern/catalog/abstract-factory/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/abstract-factory/AbstractFactoryStory").then(
      (m) => m.AbstractFactoryStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/abstract-factory/AbstractFactoryThumbnail").then(
      (m) => m.AbstractFactoryThumbnail,
    ),
  sources: [
    {
      fileName: "infra.ts",
      role: "TypeScript (InfraFactory with two families; the product types carry the family, so a mix doesn't compile)",
      language: "typescript",
      load: () => import("@/snippets/abstract-factory/infra.ts?raw"),
    },
    {
      fileName: "infra.go",
      role: "Go (the Factory interface, Cloud and Local families, an app built from one factory; the test shows a mix losing jobs)",
      language: "go",
      load: () => import("@/snippets/abstract-factory/infra.go?raw"),
    },
    {
      fileName: "infra.schema.json",
      role: "JSON Schema for the deployment config: one family setting, no setting per product; verified by check-jsonschema 0.40.0 on the lab's configs",
      language: "config",
      load: () => import("@/snippets/abstract-factory/infra.schema.json?raw"),
    },
  ],
};
