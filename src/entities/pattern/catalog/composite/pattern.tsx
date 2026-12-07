import type { Pattern } from "@/entities/pattern/model/pattern";

export const compositePattern: Pattern = {
  slug: "composite",
  name: "Composite",
  nameKo: "컴포지트",
  aliases: [
    "composite pattern",
    "object tree",
    "part-whole hierarchy",
    "컴포지트 패턴",
    "복합체 패턴",
    "객체 트리",
  ],
  kind: "pattern",
  category: "gof-structural",
  summary: "단일 객체와 묶음을 같은 인터페이스로 다룹니다",
  description:
    "GoF 구조 패턴입니다. 객체를 트리로 엮고, 잎과 잎을 담은 묶음이 같은 인터페이스를 구현해 클라이언트 코드가 둘을 구분하지 않게 합니다. 묶음은 자식에게 같은 연산을 물어 답합니다. 작은 Go와 TypeScript lab에서 연산마다 타입 분기로 가격을 매기는 장바구니와 컴포지트를 비교해, 노드 종류와 연산을 더했을 때 바뀌고 깨진 코드, 컴파일러와 린터가 잡은 것, add를 둔 위치, 재귀가 걸은 깊이를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/composite/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/composite/CompositeStory").then((m) => m.CompositeStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/composite/CompositeThumbnail").then(
      (m) => m.CompositeThumbnail,
    ),
  sources: [
    {
      fileName: "cart.ts",
      role: "TypeScript (products, gift cards and bundles behind one Item interface, add() only on Bundle, and an explicit-stack walk for deep carts)",
      language: "typescript",
      load: () => import("@/snippets/composite/cart.ts?raw"),
    },
    {
      fileName: "composite.go",
      role: "Go (the same cart as a composite; a missing method is a compile error where a leaf goes into a bundle)",
      language: "go",
      load: () => import("@/snippets/composite/composite.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint gochecksumtype, for code that keeps type switches: reports each switch that misses a kind; checked with golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/composite/golangci.yml?raw"),
    },
  ],
};
