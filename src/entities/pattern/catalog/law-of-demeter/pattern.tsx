import type { Pattern } from "@/entities/pattern/model/pattern";

export const lawOfDemeterPattern: Pattern = {
  slug: "law-of-demeter",
  name: "Law of Demeter",
  nameKo: "디미터 법칙",
  aliases: [
    "Principle of Least Knowledge",
    "LoD",
    "train wreck",
    "Tell-Don't-Ask",
    "최소 지식 원칙",
    "기차 사고",
    "묻지 말고 시키기",
  ],
  kind: "concept",
  category: "principles",
  summary: "객체는 직접 아는 가까운 객체에만 메시지를 보내고 그 너머는 모릅니다",
  description:
    "1987년 Northeastern 대학교에서 나온 객체 지향 설계의 스타일 규칙입니다. 메서드는 자기 객체, 인자, 자기 부분, 자기가 만든 객체에만 말을 걸고, 그 객체들이 돌려준 객체에는 말을 걸지 않습니다. 내부 구조가 바뀌어도 변경이 그 구조를 아는 곳에서 멈추고, 테스트에서 목이 목을 돌려줄 일이 줄어듭니다. 대가는 가운데 객체에 쌓이는 전달 메서드이고, 문법으로 호출을 세는 검사는 빌더를 잡고 속성 체인을 놓칩니다. 작은 Go lab에서 주소를 둘로 나눌 때 체인, 컴파일 오류, 바뀐 파일을 법칙을 따르기 전과 후로 세고, 늘어난 전달 메서드와 ESLint 규칙의 보고를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["OOP", "Go", "TypeScript", "ESLint"],
  loadGuide: () => import("@/entities/pattern/catalog/law-of-demeter/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/law-of-demeter/LawOfDemeterStory").then(
      (m) => m.LawOfDemeterStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/law-of-demeter/LawOfDemeterThumbnail").then(
      (m) => m.LawOfDemeterThumbnail,
    ),
  sources: [
    {
      fileName: "order.ts",
      role: "TypeScript (an Order and Customer that clients reach through one method call each; the test checks shipping and billing)",
      language: "typescript",
      load: () => import("@/snippets/law-of-demeter/order.ts?raw"),
    },
    {
      fileName: "order.go",
      role: "Go (the same Order with Ship and Bill forwarding methods; the test parses the file and fails on a call made on another call's result)",
      language: "go",
      load: () => import("@/snippets/law-of-demeter/order.go?raw"),
    },
    {
      fileName: "demeter.eslint.ts",
      role: "ESLint flat config with a no-restricted-syntax selector for chains of three calls; run with ESLint 10.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/law-of-demeter/demeter.eslint.ts?raw"),
    },
  ],
};
