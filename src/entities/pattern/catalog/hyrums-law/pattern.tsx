import type { Pattern } from "@/entities/pattern/model/pattern";

export const hyrumsLawPattern: Pattern = {
  slug: "hyrums-law",
  name: "Hyrum's Law",
  nameKo: "하이럼의 법칙",
  aliases: [
    "Hyrum's law",
    "하이럼 법칙",
    "Law of Implicit Interfaces",
    "암묵적 인터페이스의 법칙",
    "implicit interface",
    "bug-for-bug compatibility",
    "버그 호환성",
  ],
  kind: "law",
  category: "org-laws",
  summary: "사용자가 충분히 많으면 관찰 가능한 모든 동작에 누군가 의존합니다",
  description:
    "Google 핵심 라이브러리를 대규모로 고치던 Hyrum Wright의 관찰입니다. 계약에 무엇을 약속했든 사용자는 오류 메시지 문구, 결과 순서, 직렬화된 바이트, 성능 같은 관찰 가능한 동작에 기대게 되고, 결국 구현이 인터페이스가 되어 계약을 지킨 변경도 사용자를 깨뜨립니다. 패치 버전이 저절로 안전하지 않은 이유이고, Go가 맵 순회 순서를 예측할 수 없게 만들고 깨뜨린 동작을 되돌리는 GODEBUG 설정을 두는 이유입니다. 만든 Go 라이브러리에서 계약을 지킨 변경 다섯 개가 계약 테스트는 통과한 채 소비자 10개 중 5개를 깨뜨리는 실행, 늘어나는 사용자 집단의 시드 모델과 1 - (1 - p)^N 합의 예측, Go 맵을 1000번 돈 첫 키, go 명령으로 확인한 go.mod godebug 블록의 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "API design", "Versioning"],
  loadGuide: () => import("@/entities/pattern/catalog/hyrums-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/hyrums-law/HyrumsLawStory").then((m) => m.HyrumsLawStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/hyrums-law/HyrumsLawThumbnail").then(
      (m) => m.HyrumsLawThumbnail,
    ),
  sources: [
    {
      fileName: "implicit.ts",
      role: "TypeScript (the population model's prediction, a shuffle for results whose order isn't promised, and an error that carries the id as a field; the page recomputes the recorded prediction with it)",
      language: "typescript",
      load: () => import("@/snippets/hyrums-law/implicit.ts?raw"),
    },
    {
      fileName: "inventory.go",
      role: "Go (a library that promises tie order and an empty-array result, returns a NotFoundError for errors.As, and shuffles tag order on every call; tests pin each promise)",
      language: "go",
      load: () => import("@/snippets/hyrums-law/inventory.go?raw"),
    },
    {
      fileName: "go.mod",
      role: "go.mod with a godebug block keeping Go 1.20's panic(nil) behaviour; built with Go 1.26.0, go list reported DefaultGODEBUG=panicnil=1 and recover() returned nil in a test",
      language: "config",
      load: () => import("@/snippets/hyrums-law/app.go.mod?raw"),
    },
  ],
};
