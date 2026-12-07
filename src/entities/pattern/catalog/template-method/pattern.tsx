import type { Pattern } from "@/entities/pattern/model/pattern";

export const templateMethodPattern: Pattern = {
  slug: "template-method",
  name: "Template Method",
  nameKo: "템플릿 메서드",
  aliases: [
    "hook method",
    "template pattern",
    "Hollywood principle",
    "템플릿 메소드",
    "훅 메서드",
    "할리우드 원칙",
  ],
  kind: "pattern",
  category: "gof-behavioral",
  summary: "알고리즘 뼈대를 상위에 두고 일부 단계만 하위에서 바꿉니다",
  description:
    "GoF 행동 패턴입니다. 한 연산이 알고리즘의 골격을 정하고 하위 클래스나 단계 객체가 채운 단계를 부르므로, 공통 흐름과 그 수정이 한 곳에 모입니다. 골격은 훅 메서드로 확장할 지점을 정하고, 상속으로 구현하면 단계가 아닌 메서드까지 재정의한 하위 클래스가 기반 클래스 변경에 깨질 수 있습니다. 상속이 없는 Go에서는 sort.Sort가 sort.Interface를 받듯 단계를 함수 필드나 인터페이스로 넘깁니다. 복사한 가져오기 작업의 중복 줄과 고칠 파일 수, 감사 기록을 두 배로 만든 기반 클래스 변경, 바깥 단계를 부르지 않는 Go 임베딩을 TypeScript와 Go로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["GoF", "TypeScript", "Go", "Java", "Spring", "Python"],
  loadGuide: () => import("@/entities/pattern/catalog/template-method/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/template-method/TemplateMethodStory").then(
      (m) => m.TemplateMethodStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/template-method/TemplateMethodThumbnail").then(
      (m) => m.TemplateMethodThumbnail,
    ),
  sources: [
    {
      fileName: "importJob.ts",
      role: "TypeScript (runImport as the skeleton, jobs as steps objects, an onSaved hook, the source closed in one finally)",
      language: "typescript",
      load: () => import("@/snippets/template-method/importJob.ts?raw"),
    },
    {
      fileName: "template.go",
      role: "Go (a Run skeleton taking a Steps interface or a struct of functions; the test shows an embedded base type never calling the outer Parse, and sort.Sort with the same shape)",
      language: "go",
      load: () => import("@/snippets/template-method/template.go?raw"),
    },
    {
      fileName: "tsconfig.hooks.json",
      role: "TypeScript noImplicitOverride: a hook renamed in the base class fails the build (TS4113) instead of being skipped",
      language: "config",
      load: () => import("@/snippets/template-method/tsconfig.hooks.json?raw"),
    },
  ],
};
